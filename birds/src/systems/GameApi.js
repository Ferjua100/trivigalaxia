// API de ayuda sobre la partida (EXPANSIÓN 2.0): scene.api
// La usan comportamientos de enemigos, jefes, mecánicas y sistemas para ACTUAR sobre la escena sin
// tocar GameScene. Todo es seguro de llamar en cualquier momento (también durante un choque: lo que
// crea cuerpos físicos se aplaza al final del paso de física si hace falta).
// Documentación completa: docs/EXPANSION_SPEC.md → "scene.api".

import { DEPTHS, COLORS, GROUND_Y, PHYS } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import Cuenta from '../../casa/cuenta.js';
import BlockFactory from '../physics/BlockFactory.js';
import Toast from '../ui/Toast.js';
import * as Telegraph from '../ui/Telegraph.js';
import { Overlay } from '../scenes/OverlayScene.js';

export default class GameApi {
  constructor(scene) {
    this.scene = scene;
    this.deferred = [];
    this.telegraph = Telegraph;
  }

  // ---------------------------------------------------------------- tiempo
  /** Reloj de juego en ms (se para en pausa) */
  get time() {
    return this.scene.gameTime || 0;
  }

  /** Llama a fn tras ms (reloj de escena: se para en pausa) */
  after(ms, fn) {
    return this.scene.time.delayedCall(ms, () => {
      if (this.scene.sys.isActive()) fn();
    });
  }

  /** Ejecuta fn fuera del paso de física (crear/quitar cuerpos desde un choque) */
  defer(fn) {
    if (this.scene.inPhysicsStep) this.deferred.push(fn);
    else fn();
  }

  /** Lo llama GameScene tras cada paso de física */
  flush() {
    if (!this.deferred.length) return;
    const q = this.deferred;
    this.deferred = [];
    for (const fn of q) {
      try {
        fn();
      } catch (e) {
        console.error('[api] error en una acción aplazada', e);
      }
    }
  }

  // ---------------------------------------------------------------- consultas
  enemies() {
    return this.scene.enemies.filter((e) => !e.dead);
  }
  blocks() {
    return this.scene.blocks.filter((b) => !b.dead);
  }
  /** Pájaros en vuelo (incluye clones de Trío) */
  birds() {
    return this.scene.flyingBirds.filter((b) => b.state === 'flying');
  }
  /** Pájaro principal del disparo actual (o null) */
  currentBird() {
    const b = this.scene.currentBird;
    return b && b.state === 'flying' ? b : null;
  }
  boss() {
    const b = this.scene.boss;
    return b && !b.dead ? b : null;
  }
  inRadius(list, x, y, r) {
    return list.filter((e) => !e.dead && Math.hypot(e.x - x, e.y - y) <= r);
  }
  enemiesInRadius(x, y, r) {
    return this.inRadius(this.scene.enemies, x, y, r);
  }
  blocksInRadius(x, y, r) {
    return this.inRadius(this.scene.blocks, x, y, r);
  }
  findBlocks(pred) {
    return this.blocks().filter(pred);
  }
  /** Bloques por id o tag de su definición de nivel */
  blocksByTag(tag) {
    return this.blocks().filter((b) => b.tag === tag || b.id === tag);
  }

  // ---------------------------------------------------------------- creación
  /**
   * Crea un enemigo (o jefe) durante la partida: def = {type, x, y, ...} como en los niveles.
   * opts.anim: 'pop' | 'portal' | 'sky' | null. Devuelve el enemigo, o null si se aplazó.
   */
  spawnEnemy(def, opts = {}) {
    let created = null;
    this.defer(() => {
      const s = this.scene;
      const e = s.createEnemy({ ...def });
      s.enemies.push(e);
      if (opts.anim !== null && opts.anim !== false && e.anims) e.anims.appear(e, { from: opts.anim || 'pop' });
      if (s.destruction) s.destruction.wakeAll();
      created = e;
      if (opts.onCreated) opts.onCreated(e);
    });
    return created;
  }

  /** Crea un bloque ({m, x, y, w, h, angle?, ...campos 2.0}) con aparición opcional */
  spawnBlock(def, opts = {}) {
    let created = null;
    this.defer(() => {
      const s = this.scene;
      const b = BlockFactory.create(s, def);
      s.blocks.push(b);
      if (b.mover) s.movers.push(b);
      if (opts.anim !== false) {
        const sx = b.sprite.scaleX,
          sy = b.sprite.scaleY;
        b.sprite.setScale(0.01);
        s.tweens.add({ targets: b.sprite, scaleX: sx, scaleY: sy, duration: 300, ease: 'Back.easeOut' });
        if (s.destruction) s.destruction.burst('dust', b.x, b.y, 6, b.mat.dustTint);
      }
      created = b;
      if (opts.onCreated) opts.onCreated(b);
    });
    return created;
  }

  /**
   * Barrera: bloque estático (por defecto) con vida propia que se rompe como un bloque.
   * def = {x, y, w, h, angle?, hp=120, m='stone', texture='fx_barrier', static=true, invulnerable?}
   */
  createBarrier(def, opts = {}) {
    return this.spawnBlock({ m: 'stone', texture: 'fx_barrier', static: true, hp: 120, ...def }, opts);
  }

  /** Zona sensor (physics/Zones.js) */
  createZone(opts) {
    return this.scene.zones.create(opts);
  }

  // ---------------------------------------------------------------- 3.0
  /**
   * Hueco libre sobre el SUELO para algo de radio r (eventos, encuentros, refuerzos…): prueba
   * posiciones entre minX y maxX (orden barajado con `rng` si se pasa → determinista con semilla) y
   * devuelve {x, y} (y = centro apoyado en el suelo) o null. avoid: [{x}] puntos ya elegidos.
   */
  findGroundSpot(r = 34, { minX = 1150, maxX = 2200, step = 50, rng = Math.random, avoid = [], margin = 8 } = {}) {
    const s = this.scene;
    const xs = [];
    for (let x = minX; x <= maxX; x += step) xs.push(x);
    for (let i = xs.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [xs[i], xs[j]] = [xs[j], xs[i]];
    }
    const y = GROUND_Y - r - 1;
    const R = r + margin;
    const hitsRect = (b) => Math.abs(b.x - xs.cur) < b.w / 2 + R && b.y + b.h / 2 > y - R * 3; // nada encima ni al lado
    for (const x of xs) {
      xs.cur = x;
      if (avoid.some((a) => Math.abs(a.x - x) < R * 2 + 10)) continue;
      // INTEGRACIÓN 3.0: nunca dentro (ni al borde) de un foso o de un tramo de suelo hundido
      if (s.terrain && (s.terrain.holeAt(x) || s.terrain.holeAt(x - R) || s.terrain.holeAt(x + R))) continue;
      if (s.blocks.some((b) => !b.dead && hitsRect(b))) continue;
      if (s.enemies.some((e) => !e.dead && Math.abs(e.x - x) < (e.radius || 30) + R)) continue;
      return { x, y };
    }
    return null;
  }

  /**
   * Retira un enemigo SIN matarlo (huye, se esconde…): sin puntos, sin onDeath ni 'enemy:killed'.
   * Si era el último, la partida se gana igual. opts.fade (ms) = desvanecido del sprite.
   */
  removeEnemy(enemy, { fade = 250 } = {}) {
    const s = this.scene;
    if (!enemy || enemy.dead) return false;
    enemy.dead = true;
    try {
      if (enemy.stopMotion) enemy.stopMotion();
      if (enemy.detachBehaviors) enemy.detachBehaviors();
      if (enemy.shield && enemy.breakShield) enemy.breakShield(false);
      for (const a of enemy.attachments || []) if (a.obj && a.obj.scene) a.obj.destroy();
      enemy.attachments = [];
      if (enemy.body) enemy.body.isSensor = true;
    } catch (e) {
      /* limpieza opcional */
    }
    const sp = enemy.sprite;
    if (sp && sp.scene) s.tweens.add({ targets: sp, alpha: 0, duration: fade, onComplete: () => sp.destroy() });
    if (s.destruction) s.destruction.removeQueue.push(enemy);
    // si ya no queda nadie, se gana (la lista se limpia en el siguiente update)
    s.time.delayedCall(Math.max(60, fade), () => {
      if (!s.sys.isActive() || s.state === 'WIN' || s.state === 'LOSE') return;
      if (s.enemies.every((e) => e.dead) && s.state !== 'INTRO') s.checkWinSoon();
    });
    return true;
  }

  // ---------------------------------------------------------------- acciones
  /** Cura enemigos en un radio. Devuelve cuántos se curaron. */
  healEnemies({ x, y, radius = 300, amount = 10, includeBoss = false } = {}) {
    let n = 0;
    for (const e of this.enemiesInRadius(x, y, radius)) {
      if (e.kind === 'boss' && !includeBoss) continue;
      const h = e.heal ? e.heal(amount) : 0;
      if (h > 0) {
        n++;
        this.burst('star', e.x, e.y - e.radius, 4, 0x8bff8b);
        this.floatText(e.x, e.y - e.radius - 20, `+${Math.round(h)}`, { color: '#8BFF8B', size: 26 });
      }
    }
    return n;
  }

  /** Repara bloques dañados en un radio (vuelve a quitar grietas). Devuelve cuántos. */
  repairBlocks({ x, y, radius = 300, amount = Infinity } = {}) {
    let n = 0;
    for (const b of this.blocksInRadius(x, y, radius)) {
      if (b.hp >= b.maxHp) continue;
      b.repair(amount);
      n++;
      this.burst('spark', b.x, b.y, 5, 0x9fe3ff);
    }
    return n;
  }

  /** Daño directo con etiqueta de origen (p.ej. {type:'mechanic', id:'meteorShower'}) */
  damage(entity, amount, source = { type: 'mechanic' }) {
    const d = this.scene.destruction;
    if (d && entity) d.applyDamage(entity, amount, { x: entity.x, y: entity.y }, source);
  }

  explode(x, y, opts = {}) {
    return this.scene.destruction.explode(x, y, opts);
  }

  /** Monedas ganadas DENTRO del nivel (se suman al terminarlo). */
  addLevelCoins(n, x = null, y = null) {
    const s = this.scene;
    // [web] van al bote del nivel: lleno, o con el nivel ya cobrado, no cae ninguna más
    n = Math.min(n, Math.max(0, Cuenta.cabe() - (s.levelCoins || 0)));
    if (!n) return s.levelCoins;
    s.levelCoins = Math.max(0, (s.levelCoins || 0) + n);
    if (x != null && n) this.floatText(x, y, `${n > 0 ? '+' : ''}${n}`, { color: '#FFC93C', size: 30 });
    if (n > 0) AudioManager.play('coin', { minGap: 0.05 });
    return s.levelCoins;
  }

  /**
   * "Robar" monedas: solo de las ganadas en este nivel (scene.levelCoins), NUNCA del guardado.
   * Devuelve las robadas (el comportamiento puede devolverlas al morir el ladrón con addLevelCoins).
   */
  stealCoins(n, x = null, y = null) {
    const s = this.scene;
    const k = Math.min(Math.max(0, n), s.levelCoins || 0);
    if (k > 0) {
      s.levelCoins -= k;
      if (x != null) this.floatText(x, y, `-${k}`, { color: '#FF8A80', size: 28 });
    }
    return k;
  }

  /** Congela el pájaro en vuelo (o el indicado) durante ms */
  freezeBird(ms = 1200, bird = null) {
    const b = bird || this.currentBird();
    if (b && b.freeze) return b.freeze(ms);
    return false;
  }

  slowBird(factor = 0.5, ms = 1500, bird = null) {
    const b = bird || this.currentBird();
    if (b && b.slow) return b.slow(factor, ms);
    return false;
  }

  /** Gravedad del nivel en caliente (también la usa la trayectoria prevista) */
  setGravity({ x = 0, y = PHYS.gravityY } = {}) {
    const s = this.scene;
    s.gravity = { x, y };
    s.matter.world.setGravity(x, y);
    if (s.destruction) s.destruction.wakeAll();
  }

  getGravity() {
    return this.scene.gravity || { x: 0, y: PHYS.gravityY };
  }

  /**
   * VIENTO (3.0): aceleración lateral que SOLO sienten los pájaros en vuelo (en unidades de gravedad:
   * 0.28 = un 28 % de la gravedad normal, hacia la derecha si es positivo). No mueve bloques ni
   * enemigos: una tormenta nunca derriba el nivel ella sola. La trayectoria prevista la tiene en cuenta.
   * Devuelve una función que retira ESA racha (varias pueden convivir).
   */
  addWind(x) {
    const s = this.scene;
    const w = Number(x) || 0;
    s.wind = { x: ((s.wind && s.wind.x) || 0) + w };
    if (!s.windStep) {
      s.windStep = () => {
        const wx = s.wind ? s.wind.x : 0;
        if (!wx) return;
        const k = s.matter.world.engine.gravity.scale ?? 0.001;
        for (const b of s.flyingBirds) {
          const body = b.body;
          if (b.state !== 'flying' || !body || body.isStatic || body.isSleeping || body.ignoreGravity) continue;
          body.force.x += body.mass * wx * k * ((b.gravityScale && b.gravityScale.x) ?? 1);
        }
      };
      s.matter.world.on('beforeupdate', s.windStep);
      s.events.once('shutdown', () => {
        try {
          s.matter.world.off('beforeupdate', s.windStep);
        } catch (e) {
          /* escena cerrada */
        }
        s.windStep = null;
        s.wind = null;
      });
    }
    let done = false;
    return () => {
      if (done) return;
      done = true;
      if (s.wind) s.wind.x = Math.abs(s.wind.x - w) < 1e-9 ? 0 : s.wind.x - w;
    };
  }

  getWind() {
    return (this.scene.wind && this.scene.wind.x) || 0;
  }

  /**
   * PELIGRO DEL ESCENARIO (3.0): lo llaman las mecánicas y eventos que rompen cosas SIN que el jugador
   * dispare (meteoritos, suelo que se hunde…) justo antes de actuar. Durante `ms` (y mientras no haya un
   * disparo en curso) esos peligros ayudan, pero no ganan el nivel solos: como mucho derriban a 1 de cada
   * 3 enemigos del nivel; a los demás los dejan malheridos y hay que rematarlos con un pájaro.
   */
  hazard(ms = 5000) {
    const s = this.scene;
    s.hazardUntil = Math.max(s.hazardUntil || 0, (s.gameTime || 0) + ms);
    s.hazardShot = s.shotsFired || 0; // el plazo se anula en cuanto el jugador vuelve a disparar
    if (s.hazardBudget == null) {
      const n = Math.max(s.enemies.filter((e) => !e.dead && e.kind !== 'boss').length, ((s.level && s.level.enemies) || []).filter((e) => e.type !== 'boss').length);
      s.hazardBudget = Math.floor(n / 3);
      s.hazardKills = 0;
    }
  }

  /** Lo consulta Enemy.takeDamage con un golpe mortal: devuelve el daño que de verdad se aplica */
  guardHazardKill(enemy, amount) {
    const s = this.scene;
    if (!s.hazardUntil || (s.gameTime || 0) > s.hazardUntil || s.state === 'FLIGHT' || (s.shotsFired || 0) !== s.hazardShot || enemy.kind === 'boss' || amount < enemy.hp) return amount;
    if (s.hazardKills < s.hazardBudget) {
      s.hazardKills++;
      return amount;
    }
    // sobrevive malherido (una cuarta parte de su vida como mucho): lo remata el jugador
    const floor = Math.max(1, Math.min(enemy.hp, Math.ceil(enemy.maxHp * 0.25)));
    if ((enemy.hazardSaid || 0) < (s.gameTime || 0)) {
      enemy.hazardSaid = (s.gameTime || 0) + 2500;
      this.floatText(enemy.x, enemy.y - (enemy.radius || 30) - 30, '¡Aguanta!', { color: '#FFE0B2', size: 28 });
    }
    return Math.max(0, enemy.hp - floor);
  }

  /** Añade pájaros a la cola (refuerzos). ids = ['red', ...] */
  addBirds(ids, { toast = null } = {}) {
    this.scene.addBirds(ids);
    if (toast) this.toast(toast, { color: COLORS.primary, icon: 'icon_heart' });
  }

  // ---------------------------------------------------------------- efectos
  shake(ms = 200, intensity = 0.008) {
    this.scene.cameras.main.shake(ms, intensity);
  }
  toast(text, opts = {}) {
    return Toast.show(this.scene, text, { duration: 1500, ...opts });
  }

  /**
   * Pista de mecánica EN COLA: nunca tapa la pregunta ni se solapa con otra pista.
   * Se muestra solo cuando el jugador apunta (estado AIM), una detrás de otra; si el jugador
   * lanza mientras se ve, se retira para no tapar el vuelo. opts = las de toast() (+ duration).
   */
  hint(text, opts = {}) {
    if (!this.hintQueue) this.hintQueue = [];
    this.hintQueue.push({ text, opts });
    this.pumpHints();
  }

  /** Bucle interno de la cola de pistas (sondeo ligero con el reloj de escena) */
  pumpHints() {
    if (this.hintTimer || !this.hintQueue || !this.hintQueue.length) return;
    const scene = this.scene;
    const tick = () => {
      this.hintTimer = null;
      if (!scene.sys || !scene.sys.isActive()) return;
      const st = scene.state;
      // la pista visible se retira si el jugador ya no está apuntando
      if (this.hintShown && this.hintShown.scene && st !== 'AIM') {
        Toast.dismiss(scene, this.hintShown);
        this.hintShown = null;
      }
      // …y espera si la capa global está enseñando un aviso (logro, misión) en esa misma zona
      const busy = (this.hintShown && this.hintShown.scene && this.time < this.hintUntil) || Overlay.busy();
      if (!busy && st === 'AIM' && this.hintQueue.length) {
        const { text, opts } = this.hintQueue.shift();
        const duration = opts.duration ?? 2600;
        this.hintShown = Toast.show(scene, text, { size: 30, y: 172, ...opts, duration }); // bajo la barra superior
        this.hintUntil = this.time + duration + 900; // entrada + lectura + salida + respiro
      }
      if (this.hintQueue.length || (this.hintShown && this.hintShown.scene)) {
        this.hintTimer = scene.time.delayedCall(200, tick);
      }
    };
    this.hintTimer = scene.time.delayedCall(200, tick);
  }
  floatText(x, y, text, style) {
    return this.scene.destruction.floatText(x, y, text, style);
  }
  burst(name, x, y, n = 6, tint = null) {
    if (this.scene.destruction) this.scene.destruction.burst(name, x, y, n, tint);
  }
  addScore(points, x, y, style) {
    this.scene.addScore(points, x, y, style);
  }
  sfx(name, opts) {
    AudioManager.play(name, opts);
  }
  panTo(x, ms = 600, cb) {
    this.scene.panTo(x, ms, cb);
  }
  /** Aviso de ataque (ui/Telegraph.js) */
  warnRing(x, y, radius, opts) {
    return Telegraph.ring(this.scene, x, y, radius, opts);
  }
  warnArrow(x1, y1, x2, y2, opts) {
    return Telegraph.arrow(this.scene, x1, y1, x2, y2, opts);
  }
  banner(text, opts) {
    return Telegraph.banner(this.scene, text, opts);
  }
  /** y del suelo */
  get groundY() {
    return GROUND_Y;
  }
  get depths() {
    return DEPTHS;
  }
}

export { GameApi };
