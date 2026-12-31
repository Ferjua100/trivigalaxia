// Sistema de DESAFÍOS (dueño: agente missions-ui). Prioridad 30 en el bus de ganchos.
//
// 1) Partidas con mode 'challenge' (GameScene recibe {mode:'challenge', challengeId}): aplica las reglas
//    del tipo de desafío (data/challenges.js + `level.challenge` de data/levels/challenges.js):
//      time       cuenta atrás (se para en la intro, en la pausa y durante la explicación de un fallo);
//                 al llegar a 0 → derrota.
//      precision  las entradas {target:true} del nivel se convierten en DIANAS flotantes (enemigo
//                 'basic' con textura fx_target, cuerpo estático): romperlas todas = victoria.
//      oneshot    un solo pájaro (el nivel ya lo define); medalla por puntos.
//      tables     getQuestionConstraints → solo la tabla elegida; oleadas que aparecen al limpiar la anterior.
//      survival   oleadas sin fin generadas a partir de SURVIVAL_TEMPLATES; 3 vidas (se pierde una al
//                 quedarse sin pájaros: llegan refuerzos con onOutOfBirds). Sin vidas: victoria si se
//                 llegó a la medalla de bronce, si no, derrota.
//    onWin: calcula la métrica, la medalla, paga SOLO la mejora (monedas + cosmético del oro), guarda el
//    mejor resultado en save.challenges.best[id] = {score, stars (= medalla 0-3), medal, value, t, plays}
//    y deja el resumen en result.extra.challenge (lo enseña VictoryScene).
// 1b) 3.0 — NIVELES SECRETOS con reglas (dueño: agente secrets). Un nivel secreto con `level.challenge`
//    activa este sistema también en mode 'secret' (sin ficha de data/challenges.js ni medallas: el progreso y
//    las 3 estrellas son los del nivel secreto, save.secretLevels). Reglas (challenge.type):
//      oneshot    UN lanzamiento: el nivel se queda con su primer pájaro (birds: n para dejar más).
//      time       cuenta atrás {timeLimit}; al despejar, los segundos que sobran dan puntos (→ estrellas).
//      tables     solo la tabla {table}; oleadas extra opcionales {waves:[{blocks, enemies}]}.
//      tough      enemigos especialmente RESISTENTES {hpScale: 2}: insignia de escudo sobre cada uno.
//      legendary  como `tough` (hpScale 1,5 por defecto) con rótulo de nivel legendario.
//      survival   OLEADAS FINITAS {waves: n | [{blocks, enemies}], lives: 3, birdsPerWave, refillBirds}:
//                 se gana al superar la última; sin vidas → derrota (se puede repetir sin perder nada).
//      treasure   TESORO, objetivo propio {chests:[{x, y, hiddenBehind:'tag', gold, coins}]}: los cofres están
//                 escondidos dentro de estructuras con tag; al derribarlas aparecen y se abren. Se gana al
//                 encontrar TODOS los cofres (queden o no enemigos): GameScene.customObjective → objectiveMet().
//    Modificadores válidos en cualquier tipo: {table: 7} (solo esa tabla) y {hpScale: 1.5} (más vida).
//    Deja el resumen en result.extra.secretRule (Victoria) e info.extra.secret (Derrota).
// 2) En TODAS las partidas (campaña, entrenamiento, desafíos) alimenta las misiones diarias/semanales con
//    lo que el EventBus no cuenta: pájaros distintos lanzados, lanzamientos con cosméticos y enemigos nuevos
//    descubiertos (result.extra.discovered para Victoria).

import SaveManager from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import AudioManager from '../core/AudioManager.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import { GAME_W, COLORS, FONTS, DEPTHS } from '../config/constants.js';
import { segDist, BirdTouch } from './util.js';
import { getChallenge, medalFor, coinsUpTo, formatMetric, MEDALS, MEDAL_INFO, CHALLENGE_TYPES } from '../data/challenges.js';
import { SURVIVAL_TEMPLATES } from '../data/levels/challenges.js';
import { ENEMIES } from '../data/enemies.js';
import { getCosmetic, isOwned, own, equippedFor } from '../data/cosmetics.js';
import DailyMissions from '../progression/DailyMissions.js';
import { ensureChallengeArt } from '../scenes/ChallengesScene.js';

const M = () => Phaser.Physics.Matter.Matter;
// estados de GameScene en los que corre el reloj del Contrarreloj
const CLOCK_STATES = new Set(['QUESTION', 'AIM', 'FLIGHT', 'RESOLVE']);

// ---- 3.0: reglas de niveles secretos ----
/** Nombres admitidos en level.challenge.type → tipo interno */
const TYPE_ALIASES = { oneShot: 'oneshot', oneshot: 'oneshot', time: 'time', timed: 'time', tables: 'tables', table: 'tables', survival: 'survival', waves: 'survival', tough: 'tough', resistant: 'tough', treasure: 'treasure', legendary: 'legendary', precision: 'precision' };
/** Aspecto de la ficha del HUD para los tipos que no existen en data/challenges.js */
export const SECRET_RULES = {
  tough: { id: 'tough', name: 'Enemigos resistentes', icon: 'icon_sec_tough', color: 0x5c7cfa, dark: 0x364fc7 },
  treasure: { id: 'treasure', name: 'Tesoro', icon: 'icon_lv_treasure', color: 0xd99a10, dark: 0x9a6a00 },
  legendary: { id: 'legendary', name: 'Legendario', icon: 'icon_lv_legendary', color: 0x7e57c2, dark: 0x4a2f8f },
};
const TIME_BONUS = 120; //  puntos por segundo sobrante (contrarreloj secreto)
const WAVE_BONUS = 1500; // puntos por oleada superada (supervivencia secreta)
const CHEST_POINTS = 3000;
const CHEST_SIZE = 84;
const CHEST_TOUCH_R = 46;

export default class ChallengeSystem {
  static systemName = 'ChallengeSystem';

  constructor(scene) {
    this.scene = scene;
    // 3.0: un nivel secreto con level.challenge usa las mismas reglas (sin ficha ni medallas)
    this.secret = scene.mode === 'secret' && !!(scene.level && scene.level.challenge);
    this.active = scene.mode === 'challenge' || this.secret;
    this.challengeId = scene.challengeId || null;
    this.def = this.active && !this.secret ? getChallenge(this.challengeId) : null;
    this.cfg = {};
    this.type = this.def ? this.def.type : null;
    this.chests = []; //      tesoro: [{def, x, y, img, state:'hidden'|'shown'|'open', tag}]
    this.chestsFound = 0;
    this.touch = new BirdTouch();
    this.turn = 0;
    this.nextGlint = 0;
    this.bonusGiven = false;
    this.elapsed = 0; // ms de reloj (Contrarreloj)
    this.clockStarted = false;
    this.wrong = 0;
    this.correct = 0;
    this.wavesCleared = 0;
    this.lives = 0;
    this.ended = false;
    this.timeUp = false;
    this.hud = null;
    this.discovered = [];
    // enemigos descubiertos en esta partida (RewardsSystem los marca en su create, después del nuestro)
    this.onDiscovered = (ev) => {
      for (const t of (ev && ev.types) || []) if (ENEMIES[t] && t !== 'boss' && !this.discovered.includes(t)) this.discovered.push(t);
    };
    EventBus.on('collection:discovered', this.onDiscovered);
    try {
      DailyMissions.levelStart();
    } catch (e) {
      /* misiones opcionales */
    }
  }

  // ---------------------------------------------------------------------------
  // Preparación
  // ---------------------------------------------------------------------------
  prepareLevel(level) {
    if (!this.active || !level) return;
    this.cfg = level.challenge || {};
    this.type = TYPE_ALIASES[this.cfg.type] || this.cfg.type || this.type;
    if (this.secret) this.prepareSecret(level);
    if (this.type === 'precision') {
      // dianas: enemigos 'basic' con otra textura, sin gravedad y estáticos (ver create)
      level.enemies = (level.enemies || []).map((e) => (e.target ? this.targetDef(e) : e));
      this.targetsTotal = level.enemies.filter((e) => e.isTarget).length;
    }
    if (this.type === 'survival') this.lives = Math.max(1, Number(this.cfg.lives) || 3);
    if (this.type === 'tables') this.totalWaves = 1 + (Array.isArray(this.cfg.waves) ? this.cfg.waves : []).length;
    if (this.secret && this.type === 'survival') this.totalWaves = Array.isArray(this.cfg.waves) ? 1 + this.cfg.waves.length : Math.max(2, Number(this.cfg.waves) || 4);
  }

  // ---------------------------------------------------------------------------
  // 3.0: reglas de niveles secretos
  // ---------------------------------------------------------------------------
  /** Multiplicador de vida de los enemigos (tough / legendary / modificador hpScale) */
  hpScale() {
    const k = Number(this.cfg.hpScale);
    if (k > 0) return k;
    return this.type === 'tough' ? 2 : this.type === 'legendary' ? 1.5 : 1;
  }

  toughen(e) {
    const k = this.hpScale();
    if (!(k > 1.001) || !e || e.type === 'boss' || e.isTarget) return e;
    const base = Number(e.hp) > 0 ? Number(e.hp) : (ENEMIES[e.type] || ENEMIES.basic).hp || 16;
    return { ...e, hp: Math.round(base * k), tough: true };
  }

  prepareSecret(level) {
    const k = this.hpScale();
    if (k > 1.001) level.enemies = (level.enemies || []).map((e) => this.toughen(e));
    if (this.type === 'oneshot') {
      level.birds = (level.birds || ['red']).slice(0, Math.max(1, Number(this.cfg.birds) || 1));
      level.noCompanion = true;
    }
    if (this.type === 'treasure') this.chestDefs = (Array.isArray(this.cfg.chests) ? this.cfg.chests : []).filter((c) => c && Number.isFinite(c.x) && Number.isFinite(c.y));
  }

  /** Insignia de escudo sobre un enemigo resistente (sigue al dibujo) */
  markTough(e) {
    if (!e || e.dead || e.toughBadge || !e.def || !e.def.tough || typeof e.attach !== 'function') return;
    const s = this.scene;
    const img = s.add.image(e.x, e.y, PlaceholderFactory.ensure(s, 'icon_sec_tough')).setDepth(DEPTHS.enemies + 1.2);
    img.setScale((e.radius * 0.95) / Math.max(img.width, img.height));
    e.toughBadge = img;
    e.attach(img, { dx: -e.radius * 0.62, dy: -e.radius * 0.78, inheritAlpha: true });
  }

  // ---- tesoro ------------------------------------------------------------------
  buildChests() {
    const s = this.scene;
    for (const c of this.chestDefs || []) {
      const key = PlaceholderFactory.ensure(s, c.gold ? 'obj_chest_gold' : 'obj_chest_wood');
      const img = s.add.image(c.x, c.y, key).setDepth(DEPTHS.blocks - 0.5);
      const size = c.size || CHEST_SIZE;
      img.setScale(size / Math.max(img.width, img.height));
      const tag = c.hiddenBehind || null;
      // sin bloques vivos con ese tag no hay nada que derribar: el cofre se ve desde el principio
      const hidden = !!tag && s.blocks.some((b) => !b.dead && b.tag === tag);
      img.setVisible(!hidden);
      this.chests.push({ def: c, x: c.x, y: c.y, img, size, tag, state: hidden ? 'hidden' : 'shown' });
    }
  }

  onStructureDestroyed(tag) {
    if (!this.secret || this.type !== 'treasure') return;
    for (const ch of this.chests) {
      if (ch.state !== 'hidden' || ch.tag !== tag) continue;
      this.showChest(ch);
    }
  }

  /** El cofre queda a la vista (cae al suelo si estaba en alto) y se abre solo */
  showChest(ch) {
    const s = this.scene;
    ch.state = 'shown';
    const base = ch.img.scale;
    ch.img.setVisible(true).setAlpha(0).setScale(base * 0.4).setDepth(DEPTHS.enemies + 1.3);
    AudioManager.play('sec_chest_found');
    s.api.burst('star', ch.x, ch.y, 10);
    const floorY = ch.def.drop === false ? ch.y : Math.max(ch.y, s.api.groundY - ch.size * 0.42);
    s.tweens.add({ targets: ch.img, alpha: 1, scale: base, duration: 320, ease: 'Back.easeOut' });
    s.tweens.add({
      targets: ch.img,
      y: floorY,
      duration: Math.min(700, 180 + Math.abs(floorY - ch.y) * 2),
      ease: 'Bounce.easeOut',
      onComplete: () => {
        ch.y = floorY;
        if (ch.def.auto !== false) s.time.delayedCall(260, () => this.openChest(ch));
      },
    });
  }

  openChest(ch) {
    const s = this.scene;
    if (!ch || ch.state === 'open' || !s.sys.isActive() || s.state === 'LOSE') return false;
    ch.state = 'open';
    this.chestsFound++;
    AudioManager.play('sec_chest_open');
    s.tweens.add({
      targets: ch.img,
      angle: { from: -7, to: 7 },
      duration: 70,
      yoyo: true,
      repeat: 3,
      onComplete: () => {
        if (!ch.img.scene) return;
        ch.img.setAngle(0).setTexture(PlaceholderFactory.ensure(s, 'obj_chest_open'));
        ch.img.setScale((ch.size * 1.12) / Math.max(ch.img.width, ch.img.height));
        s.tweens.add({ targets: ch.img, scaleX: ch.img.scaleX * 1.15, scaleY: ch.img.scaleY * 1.15, duration: 160, yoyo: true, ease: 'Sine.easeOut' });
        s.api.burst('star', ch.x, ch.y - 20, 16);
        s.api.addLevelCoins(Number(ch.def.coins) > 0 ? Number(ch.def.coins) : ch.def.gold ? 25 : 12, ch.x, ch.y - 96);
        s.api.addScore(CHEST_POINTS * (ch.def.gold ? 2 : 1), ch.x, ch.y - 56, { color: '#FFC93C', size: 40 });
      },
    });
    this.refreshHud();
    const total = this.chests.length;
    if (this.chestsFound >= total) this.treasureDone();
    else s.api.banner(`¡Cofre encontrado!\n${this.chestsFound} de ${total}`, { color: '#FFF59D', stroke: '#7A4A00', size: 52, ms: 1300, y: 300 });
    return true;
  }

  /** Todos los cofres: los gremlins que queden salen corriendo y la partida se gana */
  treasureDone() {
    const s = this.scene;
    this.ended = true;
    AudioManager.play('sec_treasure_all');
    s.api.banner('¡Has encontrado\ntodos los cofres!', { color: '#FFF59D', stroke: '#7A4A00', size: 62, ms: 1900, y: 300 });
    s.time.delayedCall(650, () => {
      if (!s.sys.isActive() || s.state === 'LOSE' || s.state === 'WIN') return;
      for (const e of s.enemies.slice()) {
        if (e.dead) continue;
        if (s.destruction) s.destruction.burst('dust', e.x, e.y, 8, 0xc9b3f5);
        s.api.removeEnemy(e, { fade: 260 });
      }
      // fuera de un vuelo nadie comprueba el objetivo: se da por ganada aquí
      if (s.state === 'QUESTION' || s.state === 'AIM') s.checkWinSoon();
    });
  }

  /** GameScene.customObjective(): en los niveles de tesoro manda encontrar los cofres */
  objectiveMet() {
    if (!this.secret || this.type !== 'treasure' || !this.chests.length) return undefined;
    return this.chestsFound >= this.chests.length;
  }

  onBirdUpdate(bird) {
    if (!this.secret || this.type !== 'treasure') return;
    this.touch.step(bird, (x0, y0, x1, y1) => {
      for (const ch of this.chests) {
        if (ch.state !== 'shown') continue;
        if (segDist(ch.x, ch.y, x0, y0, x1, y1) <= CHEST_TOUCH_R + (bird.radius || 26)) this.openChest(ch);
      }
    });
  }

  onBirdFinished(bird) {
    this.touch.forget(bird);
  }

  onAimStart(bird, turn) {
    this.turn = turn || this.turn + 1;
  }

  /** Pista suave: desde el 3.er turno, un destello sobre una estructura que esconde un cofre */
  glint(time) {
    if (this.turn < 3 || time < this.nextGlint) return;
    this.nextGlint = time + 4200;
    const hidden = this.chests.filter((c) => c.state === 'hidden');
    if (!hidden.length) return;
    const ch = hidden[Math.floor(Math.random() * hidden.length)];
    const s = this.scene;
    const st = s.add.image(ch.x, ch.y - 10, 'particle_star').setDepth(DEPTHS.fx).setScale(0.2).setAlpha(0).setTint(0xfff59d);
    s.tweens.add({ targets: st, alpha: 1, scale: 0.9, angle: 120, duration: 420, yoyo: true, ease: 'Sine.easeInOut', onComplete: () => st.destroy() });
  }

  targetDef(e) {
    return {
      type: 'basic',
      x: e.x,
      y: e.y,
      isTarget: true,
      ignoreGravity: true,
      noRotate: true,
      data: { texture: 'fx_target', hurtTexture: null, hp: 8, points: 3000, radius: 36, vulnerability: 1.6, noRotate: true, hurtFx: false },
    };
  }

  /** Las dianas no son gremlins: tipo propio 'target' (no cuentan como enemigo descubierto en el álbum) */
  onEnemySpawn(e) {
    if (this.active && e && e.def && e.def.isTarget) e.type = 'target';
  }

  create(scene) {
    if (!this.active) return;
    ensureChallengeArt(scene);
    if (this.secret) {
      for (const e of scene.enemies) this.markTough(e);
      if (this.type === 'treasure') this.buildChests();
      const hints = {
        oneshot: '¡Solo tienes un lanzamiento! Apunta con calma.',
        time: '¡Contrarreloj! El reloj se para mientras ves una explicación.',
        tough: 'Estos gremlins aguantan más golpes de lo normal.',
        legendary: 'Nivel legendario: los gremlins son más duros. ¡Tú puedes!',
        survival: 'Supera todas las oleadas. Si te quedas sin pájaros pierdes una vida.',
        treasure: 'Derriba las estructuras para encontrar los cofres escondidos.',
        tables: this.cfg.table ? `Todas las preguntas son de la tabla del ${this.cfg.table}.` : null,
      };
      const h = this.cfg.hint || hints[this.type];
      if (h && scene.api && scene.api.hint) scene.api.hint(h, { color: (SECRET_RULES[this.type] || CHALLENGE_TYPES[this.type] || {}).color || 0x7e57c2, icon: (SECRET_RULES[this.type] || CHALLENGE_TYPES[this.type] || {}).icon });
    }
    if (this.type === 'precision') {
      for (const e of scene.enemies) {
        if (!e.def || !e.def.isTarget) continue;
        try {
          M().Body.setStatic(e.body, true);
        } catch (err) {
          /* el cuerpo sigue sin gravedad */
        }
        e.isTarget = true;
        // la diana gira despacio (solo el dibujo)
        scene.tweens.add({ targets: e.sprite, angle: { from: -8, to: 8 }, duration: 1400 + Math.random() * 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
    }
    // el rótulo del HUD muestra el nombre del desafío (no su id interno 'c-…')
    if (scene.hud && scene.hud.levelText && this.def) scene.hud.levelText.setText(`Desafío: ${this.def.name}`);
    this.buildHud();
  }

  // ---------------------------------------------------------------------------
  // HUD del desafío (centro, bajo la barra de estrellas)
  // ---------------------------------------------------------------------------
  buildHud() {
    const s = this.scene;
    const t = SECRET_RULES[this.type] || CHALLENGE_TYPES[this.type];
    if (!t) return;
    PlaceholderFactory.ensure(s, t.icon);
    const c = s.add.container(GAME_W / 2, 142).setScrollFactor(0).setDepth(DEPTHS.hud + 2);
    const g = s.add.graphics().setScrollFactor(0);
    c.add(g);
    const icon = s.add.image(-150, 0, t.icon).setScrollFactor(0);
    icon.setScale(58 / Math.max(icon.width, icon.height));
    c.add(icon);
    const txt = s.add
      .text(18, 0, '', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '34px', color: '#FFFFFF', stroke: '#3B2414', strokeThickness: 7 })
      .setOrigin(0.5)
      .setScrollFactor(0);
    c.add(txt);
    this.hud = { c, g, icon, txt, hearts: [], w: 380, color: t.color };
    if (this.type === 'survival') {
      for (let i = 0; i < this.lives; i++) {
        const h = s.add.image(110 + i * 40, 0, 'icon_heart').setScrollFactor(0);
        h.setScale(34 / Math.max(h.width, h.height));
        c.add(h);
        this.hud.hearts.push(h);
      }
      txt.x = -40;
    }
    this.drawHudBg(t.color);
    this.refreshHud();
  }

  drawHudBg(color) {
    const { g, w } = this.hud;
    g.clear();
    g.fillStyle(0x000000, 0.25).fillRoundedRect(-w / 2, -30, w, 68, 34);
    g.fillStyle(COLORS.border, 1).fillRoundedRect(-w / 2 - 4, -38, w + 8, 72, 36);
    g.fillStyle(color, 1).fillRoundedRect(-w / 2, -34, w, 64, 32);
    g.fillStyle(0xffffff, 0.25).fillRoundedRect(-w / 2 + 16, -30, w - 32, 14, 7);
  }

  refreshHud() {
    if (!this.hud) return;
    const { txt } = this.hud;
    switch (this.type) {
      case 'time': {
        const left = Math.max(0, (this.cfg.timeLimit || 150) - this.elapsed / 1000);
        txt.setText(formatMetric('time', left));
        const danger = left <= 15;
        if (danger !== this.hud.danger) {
          this.hud.danger = danger;
          this.drawHudBg(danger ? COLORS.bad : this.hud.color);
          if (danger) this.scene.tweens.add({ targets: this.hud.c, scale: 1.08, duration: 400, yoyo: true, repeat: -1 });
        }
        break;
      }
      case 'precision': {
        const left = this.scene.enemies.filter((e) => e.isTarget && !e.dead).length;
        txt.setText(`Dianas: ${(this.targetsTotal || 0) - left}/${this.targetsTotal || 0}`);
        break;
      }
      case 'oneshot':
        txt.setText('¡Un solo disparo!');
        break;
      case 'tables':
        txt.setText(`Tabla del ${this.cfg.table}  ·  ${Math.min(this.totalWaves, this.wavesCleared + 1)}/${this.totalWaves}`);
        txt.setScale(txt.width > 300 ? 300 / txt.width : 1);
        break;
      case 'tough':
        txt.setText('¡Muy resistentes!');
        txt.setScale(txt.width > 290 ? 290 / txt.width : 1);
        break;
      case 'legendary':
        txt.setText('Nivel legendario');
        txt.setScale(txt.width > 290 ? 290 / txt.width : 1);
        break;
      case 'treasure':
        txt.setText(`Cofres: ${this.chestsFound}/${this.chests.length}`);
        break;
      case 'survival':
        txt.setText(this.secret ? `Oleada ${Math.min(this.totalWaves, this.wavesCleared + 1)}/${this.totalWaves}` : `Oleada ${this.wavesCleared + 1}`);
        this.hud.hearts.forEach((h, i) => {
          if (i < this.lives) h.clearTint().setAlpha(1);
          else h.setTint(0x333344).setAlpha(0.5);
        });
        break;
      default:
        break;
    }
  }

  // ---------------------------------------------------------------------------
  // Reglas
  // ---------------------------------------------------------------------------
  getQuestionConstraints() {
    if (!this.active) return null;
    if (this.type === 'tables' && this.cfg.table) return { tables: [this.cfg.table] };
    if (this.secret && this.cfg.table) return { tables: [this.cfg.table] }; // 3.0: modificador de tabla en cualquier regla
    return null;
  }

  onQuestion() {
    if (this.active && this.type === 'time') this.clockStarted = true;
  }

  /**
   * 3.0 (secretos): red de seguridad. Si el ÚLTIMO enemigo cae mientras el jugador responde o apunta (algo
   * que se derrumba tarde), GameScene no lo comprueba hasta el siguiente disparo: aquí se da por ganada
   * tras 0,6 s. Con oleadas solo vale cuando ya no queda ninguna; el tesoro tiene su propio final.
   */
  secretSafetyNet(time) {
    const sc = this.scene;
    const waves = this.type === 'tables' || this.type === 'survival';
    if (this.type === 'treasure' || sc.winPending || (sc.state !== 'QUESTION' && sc.state !== 'AIM') || sc.enemies.length || (waves && !this.ended) || this.timeUp) {
      this.emptySince = 0;
      return;
    }
    if (!this.emptySince) this.emptySince = time;
    else if (time - this.emptySince > 600 && sc.systems.canWin()) sc.checkWinSoon();
  }

  update(time, dt) {
    if (!this.active) return;
    if (this.secret) this.secretSafetyNet(time);
    if (this.ended) return;
    if (this.secret && this.type === 'treasure') return this.glint(time);
    if (this.type !== 'time' || !this.clockStarted || this.timeUp) return;
    if (!CLOCK_STATES.has(this.scene.state) || this.scene.winPending) return;
    this.elapsed += dt;
    const limit = (this.cfg.timeLimit || 150) * 1000;
    if (this.elapsed >= limit) {
      this.elapsed = limit;
      this.timeUp = true;
      this.refreshHud();
      this.scene.api.banner('¡Se acabó el tiempo!', { color: '#FFFFFF', stroke: '#C62828', size: 72, ms: 1500 });
      this.scene.time.delayedCall(700, () => this.scene.lose());
      return;
    }
    // el texto solo cambia cada segundo
    const sec = Math.floor(this.elapsed / 1000);
    if (sec !== this.lastSec) {
      this.lastSec = sec;
      this.refreshHud();
    }
  }

  onAnswer({ correct } = {}) {
    if (!this.active) return;
    if (correct) this.correct++;
    else this.wrong++;
  }

  /** Enemigos vivos (las oleadas se encadenan cuando no queda ninguno) */
  alive() {
    return this.scene.enemies.filter((e) => !e.dead).length;
  }

  onEnemyKilled() {
    if (!this.active) return;
    if (this.type === 'precision') this.refreshHud();
    // 3.0 (secreto contrarreloj): al despejar, los segundos que sobran valen puntos (→ estrellas)
    if (this.secret && this.type === 'time' && !this.bonusGiven && !this.timeUp && this.alive() === 0) {
      this.bonusGiven = true;
      const left = Math.max(0, Math.floor((this.cfg.timeLimit || 150) - this.elapsed / 1000));
      this.timeLeft = left;
      if (left > 0) {
        const cam = this.scene.cameras.main;
        this.scene.api.addScore(left * TIME_BONUS, cam.scrollX + GAME_W / 2, 250, { color: '#FFC93C', size: 44 });
        this.scene.api.banner(`¡Te sobran ${left} segundos!`, { color: '#FFF59D', stroke: '#3B2414', size: 54, ms: 1500, y: 330 });
      }
    }
    if ((this.type !== 'tables' && this.type !== 'survival') || this.ended) return;
    if (this.alive() > 0) return;
    this.wavesCleared++;
    if (this.secret && this.type === 'survival') {
      const cam = this.scene.cameras.main;
      this.scene.api.addScore(WAVE_BONUS * this.wavesCleared, cam.scrollX + GAME_W / 2, 250, { color: '#FFC93C', size: 44 });
      if (this.wavesCleared >= this.totalWaves) {
        this.ended = true; // última oleada: GameScene gana sola
        this.refreshHud();
        return;
      }
      this.spawnWave(Array.isArray(this.cfg.waves) ? this.cfg.waves[this.wavesCleared - 1] : this.survivalWave(this.wavesCleared + 1));
      return;
    }
    if (this.type === 'tables') {
      if (this.wavesCleared >= this.totalWaves) {
        this.ended = true; // última oleada: GameScene gana sola
        this.refreshHud();
        return;
      }
      this.spawnWave(this.cfg.waves[this.wavesCleared - 1]);
    } else {
      if (this.wavesCleared >= (this.cfg.maxWaves || 30)) {
        this.ended = true;
        this.refreshHud();
        return;
      }
      this.spawnWave(this.survivalWave(this.wavesCleared + 1));
    }
  }

  /** Oleada n de Supervivencia: plantilla rotatoria y gremlins más duros poco a poco */
  survivalWave(n) {
    const tpl = SURVIVAL_TEMPLATES[(n - 1) % SURVIVAL_TEMPLATES.length];
    const pool = n <= 2 ? ['basic'] : n <= 4 ? ['basic', 'bucket'] : n <= 7 ? ['bucket', 'basic', 'helmet'] : ['helmet', 'bucket'];
    const types = [0, 1, 2, 3].map((i) => pool[(n + i) % pool.length]);
    const wave = tpl(types);
    const k = (Number(this.cfg.hpScale) || 1) * (1 + Math.min(0.5, 0.04 * (n - 1)));
    wave.enemies = wave.enemies.map((e) => (k > 1.001 ? { ...e, hp: Math.round(((ENEMIES[e.type] || ENEMIES.basic).hp || 16) * k) } : e));
    return wave;
  }

  /** Limpia los escombros y hace aparecer la oleada (bloques + enemigos desde el cielo) */
  spawnWave(wave) {
    const s = this.scene;
    const api = s.api;
    const n = this.wavesCleared + 1;
    this.refreshHud();
    api.banner(this.type === 'survival' && !this.secret ? `¡Oleada ${n}!` : `¡Oleada ${n} de ${this.totalWaves}!`, { color: '#FFF59D', stroke: '#3B2414', size: 70, ms: 1300 });
    api.sfx && api.sfx('pop');
    api.defer(() => {
      for (const b of s.blocks) {
        if (b.dead) continue;
        if (s.destruction) s.destruction.burst('dust', b.x, b.y, 4, b.mat && b.mat.dustTint);
        b.destroy();
      }
    });
    for (const b of wave.blocks || []) api.spawnBlock({ ...b });
    for (const e of wave.enemies || []) api.spawnEnemy(this.secret ? this.toughen({ ...e }) : { ...e }, { anim: 'sky', onCreated: (en) => this.secret && this.markTough(en) });
    // Supervivencia: 2 pájaros por oleada al principio; desde la 6.ª, solo 1 (así la partida termina)
    let extra = this.cfg.birdsPerWave || ['red'];
    if (this.type === 'survival' && n > 5 && !this.secret) extra = extra.slice(0, 1);
    if (extra.length) api.addBirds(extra.slice(), { toast: extra.length === 1 ? '¡Un pájaro más!' : `¡${extra.length} pájaros más!` });
  }

  onOutOfBirds() {
    if (!this.active || this.type !== 'survival' || this.ended) return null;
    if (this.alive() === 0) return null;
    this.lives--;
    this.refreshHud();
    const s = this.scene;
    if (this.lives > 0) {
      s.api.banner(this.lives === 1 ? '¡Pierdes una vida!\nTe queda 1' : `¡Pierdes una vida!\nTe quedan ${this.lives}`, { color: '#FFFFFF', stroke: '#C62828', size: 58, ms: 1600 });
      return (this.cfg.refillBirds || ['red', 'red', 'red']).slice();
    }
    if (this.secret) {
      // 3.0: supervivencia secreta sin vidas → derrota normal (GameScene.lose; se puede repetir)
      this.outOfLives = true;
      s.api.banner(`¡Sin vidas!\nOleadas superadas: ${this.wavesCleared} de ${this.totalWaves}`, { color: '#FFFFFF', stroke: '#C62828', size: 56, ms: 1800 });
      return null;
    }
    // sin vidas: fin de la supervivencia
    this.ended = true;
    const bronze = this.def ? this.def.medals.bronze : 3;
    if (this.wavesCleared >= bronze) {
      // se gana con las oleadas conseguidas: los gremlins restantes desaparecen (sin puntos)
      s.api.banner(`¡Fin! Has superado\n${formatMetric('waves', this.wavesCleared)}`, { color: '#FFF59D', stroke: '#3B2414', size: 60, ms: 1800 });
      for (const e of s.enemies) {
        if (e.dead) continue;
        if (s.destruction) s.destruction.burst('dust', e.x, e.y, 10, 0xc9b3f5);
        e.kill();
        if (e.removeBody) e.removeBody();
      }
    } else {
      s.api.banner(`¡Sin vidas!\nOleadas superadas: ${this.wavesCleared}`, { color: '#FFFFFF', stroke: '#C62828', size: 56, ms: 1800 });
    }
    return null;
  }

  canWin() {
    if (!this.active) return true;
    if (this.type === 'survival') return this.ended;
    return true;
  }

  // ---------------------------------------------------------------------------
  // Resultado
  // ---------------------------------------------------------------------------
  metricValue(result) {
    switch (this.def.medals.metric) {
      case 'time':
        return Math.ceil(this.elapsed / 1000);
      case 'birdsLeft':
        return result.birdsLeft || 0;
      case 'score':
        return result.score || 0;
      case 'wrong':
        return this.wrong;
      case 'waves':
        return this.wavesCleared;
      default:
        return result.score || 0;
    }
  }

  onWin(result) {
    if (this.secret && result) {
      // 3.0: resumen de la regla para la Victoria de un nivel secreto (sin medallas)
      const used = Math.ceil(this.elapsed / 1000);
      const TEXT = {
        time: `Tiempo: ${formatMetric('time', used)}`,
        oneshot: '¡Con un solo lanzamiento!',
        tables: `Tabla del ${this.cfg.table}: ${formatMetric('wrong', this.wrong)}`,
        tough: '¡Has vencido a los gremlins más duros!',
        legendary: '¡Hazaña legendaria!',
        survival: `Oleadas superadas: ${this.wavesCleared} de ${this.totalWaves}`,
        treasure: `Cofres encontrados: ${this.chestsFound} de ${this.chests.length}`,
      };
      result.extra = result.extra || {};
      result.extra.secretRule = { type: this.type, text: TEXT[this.type] || '', wrong: this.wrong, correct: this.correct, seconds: used, timeLeft: this.timeLeft ?? null, waves: this.wavesCleared, totalWaves: this.totalWaves || null, chests: this.chestsFound, totalChests: this.chests.length, lives: this.lives };
      this.addDiscovered(result);
      return;
    }
    if (this.active && !this.def && this.challengeId && result) {
      // desafío sin ficha en el catálogo (p.ej. 'c-demo' de la fundación): solo se guarda el récord
      SaveManager.update((s) => {
        const b = s.challenges.best[this.challengeId] || { score: 0, stars: 0 };
        s.challenges.best[this.challengeId] = { ...b, score: Math.max(b.score || 0, result.score || 0), stars: Math.max(b.stars || 0, result.stars || 0), t: Date.now(), plays: (b.plays || 0) + 1 };
        s.challenges.completed[this.challengeId] = true;
      });
    }
    if (!this.active || !this.def || !result) {
      this.addDiscovered(result);
      return;
    }
    const ch = this.def;
    const value = this.metricValue(result);
    const medal = medalFor(ch, value);
    const prev = SaveManager.get().challenges.best[ch.id] || null;
    const prevMedal = prev ? Number(prev.medal ?? prev.stars) || 0 : 0;
    const better = ch.medals.better === 'low' ? (a, b) => a < b : (a, b) => a > b;
    const newBest = !prev || prev.value == null || better(value, prev.value);
    // monedas: solo la mejora de medalla
    const bonus = medal > prevMedal ? coinsUpTo(ch, medal) - coinsUpTo(ch, prevMedal) : 0;
    result.coins = (result.coins || 0) + bonus;
    // cosmético del oro (la primera vez); si ya se tenía, monedas
    let cosmetic = null;
    if (medal === 3 && prevMedal < 3 && ch.rewards.gold.cosmetic) {
      const id = ch.rewards.gold.cosmetic;
      const it = getCosmetic(id);
      if (it && !isOwned(id)) {
        own(id);
        cosmetic = id;
        if (!Array.isArray(result.rewards)) result.rewards = [];
        result.rewards.push({ type: 'cosmetic', id, name: it.name, rarity: it.rarity, slot: it.slot, texture: it.texture || `cos_${id}`, source: 'challenge' });
      } else {
        result.coins += 100;
      }
    }
    SaveManager.update((s) => {
      const b = s.challenges.best[ch.id] || {};
      s.challenges.best[ch.id] = {
        score: Math.max(b.score || 0, result.score || 0),
        stars: Math.max(prevMedal, medal),
        medal: Math.max(prevMedal, medal),
        value: newBest ? value : b.value,
        t: Date.now(),
        plays: (b.plays || 0) + 1,
      };
      if (medal > 0) s.challenges.completed[ch.id] = true;
    });
    result.extra = result.extra || {};
    result.extra.challenge = {
      id: ch.id,
      type: ch.type,
      name: ch.name,
      metric: ch.medals.metric,
      value,
      valueText: formatMetric(ch.medals.metric, value),
      medal,
      medalName: medal ? MEDAL_INFO[MEDALS[medal]].name : null,
      prevMedal,
      newBest,
      bonusCoins: bonus,
      cosmetic,
    };
    if (medal > prevMedal) EventBus.emit('challenge:medal', { id: ch.id, medal, prevMedal });
    if (medal > 0) {
      try {
        DailyMissions.track('challenge', 1);
      } catch (e) {
        /* misiones opcionales */
      }
    }
    this.addDiscovered(result);
  }

  onLose(info) {
    if (this.secret && info) {
      // 3.0: motivo amable para la Derrota de un nivel secreto
      const left = this.chests.length - this.chestsFound;
      const reason = this.timeUp ? 'time' : this.outOfLives ? 'lives' : this.type === 'treasure' ? 'chests' : this.type === 'oneshot' ? 'oneshot' : 'birds';
      const TEXT = {
        time: '¡Se acabó el tiempo! Prueba a disparar un poco más rápido.',
        lives: this.wavesCleared > 0 ? `Has superado ${formatMetric('waves', this.wavesCleared)} de ${this.totalWaves}. ¡Casi lo tienes!` : 'Las oleadas son duras: apunta a la base de las estructuras y guarda los pájaros fuertes.',
        chests: left === 1 ? '¡Solo te faltaba un cofre! Derriba la estructura que lo esconde.' : `Te faltaban ${left} cofres. Fíjate en las estructuras que brillan.`,
        oneshot: 'Solo hay un lanzamiento: busca el punto débil de la estructura.',
        birds: this.hpScale() > 1 ? 'Estos gremlins son muy duros: usa el TNT y las piedras que caen.' : '¡Te has quedado sin pájaros! Busca el punto débil.',
      };
      info.extra = info.extra || {};
      info.extra.secret = { id: this.scene.secretId, name: this.scene.level.name, type: this.type, reason, text: TEXT[reason] };
      return;
    }
    if (!this.active || !this.def) return;
    const ch = this.def;
    // motivo para la escena de derrota (ver NOTAS DE INTEGRACIÓN: GameScene.lose → Defeat {extra})
    if (info) {
      const reason = this.timeUp ? 'time' : this.type === 'survival' ? 'lives' : 'birds';
      const TEXT = {
        time: '¡Se acabó el tiempo! Prueba a disparar un poco más rápido.',
        lives: `Has superado ${formatMetric('waves', this.wavesCleared)}. ¡Necesitas ${ch.medals.bronze} para la medalla de bronce!`,
        birds: this.type === 'precision' ? '¡Quedan dianas! Apunta con calma: la trayectoria te ayuda.' : '¡Te has quedado sin pájaros! Busca el punto débil.',
      };
      info.extra = info.extra || {};
      info.extra.challenge = { id: ch.id, type: ch.type, name: ch.name, reason, text: TEXT[reason] };
    }
    // se cuenta la partida y, en Supervivencia, el récord de oleadas aunque no dé medalla
    SaveManager.update((s) => {
      const b = s.challenges.best[ch.id] || { score: 0, stars: 0, medal: 0 };
      b.plays = (b.plays || 0) + 1;
      b.t = Date.now();
      if (this.type === 'survival' && (b.value == null || this.wavesCleared > b.value)) b.value = this.wavesCleared;
      s.challenges.best[ch.id] = b;
    });
  }

  addDiscovered(result) {
    if (!result || !this.discovered.length) return;
    result.extra = result.extra || {};
    result.extra.discovered = this.discovered.slice();
  }

  // ---------------------------------------------------------------------------
  // Misiones (todas las partidas)
  // ---------------------------------------------------------------------------
  onLaunch(bird) {
    if (!bird || bird.isClone) return;
    try {
      DailyMissions.trackBird(bird.id);
      const eq = equippedFor(bird.id);
      if (Object.values(eq).some((v) => v && v !== 'default')) DailyMissions.track('cosmetic', 1);
    } catch (e) {
      /* misiones opcionales */
    }
  }

  destroy() {
    EventBus.off('collection:discovered', this.onDiscovered);
    if (this.hud && this.hud.c) this.hud.c.destroy();
    this.hud = null;
    for (const ch of this.chests) if (ch.img && ch.img.scene) ch.img.destroy();
    this.chests = [];
    this.touch.clear();
  }
}
