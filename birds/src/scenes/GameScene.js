// Escena de juego: bucle PREGUNTA → APUNTAR → VUELO → RESOLVER.
// Recibe {worldId, levelIndex (0-based), mode:'campaign'|'training'|'free'|'challenge'|'secret', table?, tables?,
//         secretId? (3.0: nivel secreto 'W-Sn' → mode 'secret'), eventSeed? (3.0: semilla de eventos/encuentros),
//         challengeId? (mode 'challenge'), bossOverride? (QA: fuerza el bossType de los jefes)}
//
// EXPANSIÓN 2.0 (docs/EXPANSION_SPEC.md): this.systems (bus de ganchos, systems/SystemManager.js),
// this.api (ayudas, systems/GameApi.js), this.zones (sensores, physics/Zones.js), jefes por bossType
// (entities/bosses), gravedad por nivel (level.gravity → this.gravity), bloques cinemáticos
// (this.movers), monedas del nivel (this.levelCoins). Sin ganchos que respondan, el flujo es el v1.
//
// 4.0 (docs/V4_SPEC.md §6): MODOS INYECTABLES (core/Modes.js). {mode: 'tower'|'survival'|'ascended'|'lair'|…, run?,
// level? (nivel ya construido), onResult?} → this.modeDef (el modo registrado) construye el nivel y recibe el
// resultado; {ascended: true} es un atajo de mode 'ascended'. Los mundos 9-12 son campaña normal ('campaign').

import AssetLoader from '../core/AssetLoader.js';
import { levelBackgrounds, getScenario } from '../data/scenery.js';
import ScenerySystem from '../systems/ScenerySystem.js';
import {
  GAME_W,
  GAME_H,
  WORLD_W,
  WORLD_H,
  GROUND_Y,
  SLING_X,
  DEPTHS,
  PHYS,
  SCORE,
  FONTS,
  COLORS,
} from '../config/constants.js';
import EventBus from '../core/EventBus.js';
import SaveManager from '../core/SaveManager.js';
import AudioManager from '../core/AudioManager.js';
import { getLevel, getNextLevel, getSecretLevel } from '../data/levels/index.js';
import SecretLevels from '../progression/SecretLevels.js';
import { getWorld, WORLDS } from '../data/worlds.js';
import { BIRDS } from '../data/birds.js';
import QuestionGenerator from '../questions/QuestionGenerator.js';
import BlockFactory from '../physics/BlockFactory.js';
import Destruction from '../physics/Destruction.js';
import Slingshot from '../entities/Slingshot.js';
import Bird from '../entities/Bird.js';
import Enemy from '../entities/Enemy.js';
import { createBoss, bossInfo } from '../entities/bosses/index.js';
import SystemManager, { busAdapter } from '../systems/SystemManager.js';
import { createSystems } from '../systems/index.js';
import GameApi from '../systems/GameApi.js';
import Zones from '../physics/Zones.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import { getChallengeLevel } from '../data/levels/challenges.js';
import HUD from '../ui/HUD.js';
import QuestionPanel from '../ui/QuestionPanel.js';
import ExplanationOverlay from '../ui/ExplanationOverlay.js';
import Panel from '../ui/Panel.js';
import Button from '../ui/Button.js';
import Toast from '../ui/Toast.js';
import BossPointer from '../ui/BossPointer.js';
import Transitions from '../ui/Transitions.js';
// [MODO ENTRENAMIENTO] nivel sandbox y estadísticas de la sesión
import { getTrainingLevel } from '../data/levels/training.js';
import StatsTracker, { fmtSeconds } from '../stats/StatsTracker.js';
import Theme from '../ui/Theme.js';
// [/MODO ENTRENAMIENTO]
import Modes, { CUSTOM_MODE } from '../core/Modes.js'; // 4.0: modos inyectables
import Cuenta from '../../casa/cuenta.js'; // [web] quién paga, y qué

/** Modos que GameScene resuelve por sí misma (todo lo demás pasa por core/Modes.js) */
const BUILTIN_MODES = new Set(['campaign', 'training', 'free', 'challenge', 'secret', 'lab']);

const AIM_SCROLL_X = 0; // posición de cámara al apuntar (tirachinas y cola de pájaros visibles)
const MAX_SCROLL_X = WORLD_W - GAME_W;

/** Monedas extra por superar el reto 'fewBirds' de un nivel */
export const FEW_BIRDS_BONUS = 25;

export const STATES = {
  INTRO: 'INTRO',
  QUESTION: 'QUESTION',
  EXPLAIN: 'EXPLAIN',
  AIM: 'AIM',
  FLIGHT: 'FLIGHT',
  RESOLVE: 'RESOLVE',
  WIN: 'WIN',
  LOSE: 'LOSE',
};

/** Derrotas SEGUIDAS por nivel en esta sesión (ayuda suave: giveComebackBird). No se guarda. */
const LOSS_RUN = new Map();

export default class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  init(data = {}) {
    this.worldId = Number(data.worldId) || 1;
    this.levelIndex = Number(data.levelIndex) || 0;
    this.mode = data.mode || 'campaign';
    this.table = data.table ?? null;
    // [MODO ENTRENAMIENTO] 'training' = una tabla concreta; 'free' = tablas elegidas, sin presión
    this.isTraining = this.mode === 'training' || this.mode === 'free';
    this.tables = Array.isArray(data.tables) ? data.tables.filter((n) => Number.isInteger(n) && n >= 1 && n <= 12) : null;
    if (this.mode === 'training' && this.table != null) this.table = Phaser.Math.Clamp(Number(this.table) || 1, 1, 12);
    // [/MODO ENTRENAMIENTO]
    // EXPANSIÓN 2.0: desafíos y QA de jefes
    this.challengeId = data.challengeId || null;
    this.bossOverride = data.bossOverride || null;
    this.launchData = { worldId: this.worldId, levelIndex: this.levelIndex, mode: this.mode, table: this.table, tables: this.tables };
    if (this.challengeId) this.launchData.challengeId = this.challengeId;
    if (this.bossOverride) this.launchData.bossOverride = this.bossOverride;
    // 3.0: nivel secreto (data/levels/secret) y semilla de eventos
    this.secretId = data.secretId || null;
    if (this.secretId) {
      this.mode = 'secret';
      this.launchData.mode = 'secret';
      this.launchData.secretId = this.secretId;
    } else if (this.mode === 'secret') this.mode = this.launchData.mode = 'campaign'; // 'secret' sin id no existe
    if (data.eventSeed != null) this.launchData.eventSeed = data.eventSeed;
    // 4.0: modos inyectables (core/Modes.js). El nivel se construye AQUÍ, una sola vez por partida, y viaja en
    // launchData para que «Reiniciar» repita exactamente el mismo.
    if (data.ascended && this.mode === 'campaign') this.mode = 'ascended';
    this.modeDef = null;
    this.modeLevel = null;
    this.run = data.run ?? null;
    this.onResult = typeof data.onResult === 'function' ? data.onResult : null;
    this.returnTo = data.returnTo || null;
    this.ascended = false;
    if (!BUILTIN_MODES.has(this.mode) || (data.level && typeof data.level === 'object' && !this.secretId && !this.isTraining && this.mode !== 'challenge')) {
      const def = Modes.get(this.mode) || (data.level ? CUSTOM_MODE : null);
      let level = null;
      try {
        level = data.level && typeof data.level === 'object' ? JSON.parse(JSON.stringify(data.level)) : def && def.buildLevel ? def.buildLevel(data) : null;
      } catch (e) {
        console.error('[Game] el modo', this.mode, 'no pudo construir su nivel', e);
      }
      if (def && level) {
        if (!Modes.has(this.mode)) this.mode = 'custom';
        this.modeDef = def;
        this.modeLevel = level;
        this.ascended = this.mode === 'ascended';
        const w = (def.worldId && def.worldId(data, level)) || data.worldId || level.world || 1;
        this.worldId = Number(w) || 1;
        this.launchData = { ...data, mode: this.mode, worldId: this.worldId, levelIndex: this.levelIndex, level: JSON.parse(JSON.stringify(level)) };
      } else {
        console.warn('[Game] modo desconocido o sin nivel:', this.mode, '→ campaña');
        this.mode = this.launchData.mode = 'campaign';
      }
    }
  }

  /** 4.0: botones de salida / repetir / siguiente del modo en curso (null si es un modo clásico) */
  modeNav(outcome, result = null) {
    const def = this.modeDef;
    if (!def) return null;
    let nav = null;
    try {
      nav = def.nav ? def.nav(this.launchData, outcome, result) : null;
    } catch (e) {
      console.error('[Game] nav del modo', this.mode, e);
    }
    nav = nav || {};
    if (!nav.exit) nav.exit = this.returnTo && this.returnTo.scene ? { ...this.returnTo } : { scene: 'Menu', data: {} };
    if (nav.retry === undefined) nav.retry = { scene: 'Game', data: this.launchData };
    return nav;
  }

  /**
   * INTEGRACIÓN 3.0 (carga perezosa de fondos, core/AssetLoader.js): antes de create() se piden los fondos
   * de ESTE nivel (el suyo y los de sus fases). Misma resolución de nivel que create(), sin tocar nada.
   */
  preload() {
    try {
      const data = this.sys.settings.data || {};
      let level = null;
      if (data.customLevel) level = data.customLevel;
      else if (this.modeLevel) level = this.modeLevel; // 4.0
      else if (this.isTraining) level = null;
      else if (this.mode === 'challenge') level = getChallengeLevel(this.challengeId);
      else if (this.mode === 'secret') level = getSecretLevel(this.secretId);
      else level = getLevel(this.worldId, this.levelIndex) || getLevel(1, 0);
      const world = getWorld(level && this.mode === 'secret' ? Number(level.world) || this.worldId : this.worldId);
      const keys = levelBackgrounds(level, world && world.bg);
      const forced = ScenerySystem.forced && getScenario(ScenerySystem.forced);
      if (forced && forced.bg) keys.push(forced.bg);
      // AUDITORÍA 4.0: texturas de combate (jefe herido y piezas bp_*) solo del jefe de este nivel; en los modos
      // que montan o cambian el nivel sobre la marcha (Torre, Supervivencia, desafíos…) se piden todas.
      const bosses = ((level && level.enemies) || []).filter((e) => e && e.type === 'boss').map((e) => bossInfo(e.bossType).texture);
      const dynamic = !!((this.modeLevel && this.mode !== 'ascended') || data.customLevel || this.mode === 'challenge') && !bosses.length;
      const parts = bosses.length > 0 || dynamic || this.mode !== 'campaign' || Number(this.worldId) >= 9; // bp_*: jefes y mecánicas de los mundos 9-12
      const sprites = AssetLoader.spritesForLevel(bosses, dynamic, parts);
      AssetLoader.releaseSprites(this, sprites);
      keys.push(...sprites);
      AssetLoader.queue(this, keys);
    } catch (e) {
      console.warn('[Game] precarga de fondos', e);
    }
  }

  create() {
    // [MODO ENTRENAMIENTO] campo de entrenamiento en lugar de un nivel de campaña
    if (this.isTraining) {
      this.trainingVariant = 0;
      this.level = getTrainingLevel(0);
      // fondo: el mundo donde se practica esa tabla (modo libre: el bosque)
      const t = this.mode === 'training' ? this.table : null;
      const w = t != null ? WORLDS.find((wd) => wd.tables.includes(t)) : null;
      this.worldId = w ? w.id : 1;
    } else if (this.modeLevel) {
      // 4.0: nivel construido por el modo (copia: los sistemas pueden mutarlo)
      this.level = JSON.parse(JSON.stringify(this.modeLevel));
      if (!this.level.id) this.level.id = this.mode.toUpperCase();
      if (!this.level.name) this.level.name = this.modeDef.label || '';
      if (!Array.isArray(this.level.birds) || !this.level.birds.length) this.level.birds = ['red', 'red', 'red'];
      if (!Array.isArray(this.level.starThresholds)) this.level.starThresholds = [1000, 20000, 40000];
      this.level.blocks = this.level.blocks || [];
      this.level.enemies = this.level.enemies || [];
    } else if (this.mode === 'challenge') {
      // EXPANSIÓN 2.0: nivel de desafío (data/levels/challenges.js)
      this.level = getChallengeLevel(this.challengeId);
    } else if (this.mode === 'secret') {
      // 3.0: nivel secreto; su mundo decide fondo/suelo/música por defecto
      this.level = getSecretLevel(this.secretId);
      if (this.level) {
        this.worldId = Number(this.level.world) || this.worldId;
        this.launchData.worldId = this.worldId;
      } else {
        this.mode = this.launchData.mode = 'campaign';
        this.secretId = null;
        delete this.launchData.secretId;
      }
    } else
    // [/MODO ENTRENAMIENTO]
    this.level = getLevel(this.worldId, this.levelIndex);
    if (!this.level) {
      console.warn('[Game] nivel inexistente', this.worldId, this.levelIndex, '→ 1-1');
      this.worldId = 1;
      this.levelIndex = 0;
      this.level = getLevel(1, 0);
    }
    this.world = getWorld(this.worldId);
    this.settings = SaveManager.getSettings();
    // QA: forzar el tipo de jefe ('v1' = jefe original)
    if (this.bossOverride) {
      for (const e of this.level.enemies) {
        if (e.type !== 'boss') continue;
        if (this.bossOverride === 'v1') delete e.bossType;
        else e.bossType = this.bossOverride;
      }
    }

    // ---- estado
    this.state = STATES.INTRO;
    this.paused = false;
    this.blocks = [];
    this.enemies = [];
    this.flyingBirds = [];
    this.waitingBirds = [];
    this.trailDots = [];
    this.oldTrailDots = [];
    this.score = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.shotsFired = 0; // disparos del jugador (sin clones): objetivo 'fewBirds'
    this.kills = 0; // 4.0: enemigos vencidos en esta partida (resultado de los modos)
    this.correctCount = 0;
    this.wrongCount = 0;
    this.currentQ = null;
    this.currentBird = null;
    this.explanation = null;
    this.quietSince = 0;
    this.levelStartTime = this.time.now;
    // tiempo de simulación transcurrido (ms). Se usa para el periodo de asentamiento sin daño:
    // el reloj de la escena (time.now) conserva el valor de la partida anterior al reiniciar.
    this.physTime = 0;
    // 3.0 (QA): estado de los peligros del escenario (GameApi.hazard) y del viento, limpio en cada partida
    this.hazardUntil = 0;
    this.hazardBudget = null;
    this.hazardKills = 0;
    this.hazardShot = 0;
    this.comebackBird = null;
    // reloj de juego (ms) que se detiene en pausa: vuelo, pájaros y enemigos lo usan
    this.gameTime = 0;
    this.physAcc = 0;
    this.hoppingBird = null;
    this.winPending = false;
    this.camDrag = null;
    this.peekReturn = null;
    this.pauseRoot = null;
    this.abilityHintShown = false;
    // EXPANSIÓN 2.0
    this.levelCoins = 0; // monedas ganadas dentro del nivel (scene.api.addLevelCoins / stealCoins)
    Cuenta.empieza(this); // [web]
    this.movers = [];
    this.inPhysicsStep = false;
    this.maxScrollX = MAX_SCROLL_X;
    this.systems = new SystemManager(this);
    this.api = new GameApi(this);
    // [MODO ENTRENAMIENTO] estado por sesión (la instancia de escena se reutiliza)
    this.trainingLog = [];
    this.trainingStart = Date.now();
    this.trainingRespawning = false;
    this.trainingRounds = 0;
    this.trainingSaved = false;
    this.summaryRoot = null;
    // [/MODO ENTRENAMIENTO]

    // ---- cámara y física
    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD_W, WORLD_H);
    cam.scrollX = 0;
    const engine = this.matter.world.engine;
    engine.positionIterations = 10;
    engine.velocityIterations = 8;
    engine.timing.timeScale = 1;
    // gravedad del nivel (EXPANSIÓN 2.0: level.gravity = {x?, y}); por defecto la de la v1
    const lg = this.level.gravity || {};
    this.gravity = { x: Number(lg.x) || 0, y: lg.y != null && Number.isFinite(Number(lg.y)) ? Number(lg.y) : PHYS.gravityY };
    this.matter.world.setGravity(this.gravity.x, this.gravity.y);
    this.zones = new Zones(this);
    // sistemas de la expansión: se crean ANTES que bloques y enemigos (prepareLevel puede tocar el nivel)
    createSystems(this);
    this.systems.call('prepareLevel', this.level, this);

    this.createBackground();
    this.createGround();

    // ---- sistemas
    this.destruction = new Destruction(this);
    this.blocks = BlockFactory.createAll(this, this.level.blocks || []);
    this.movers = this.blocks.filter((b) => b.mover);
    this.enemies = (this.level.enemies || []).map((e) => this.createEnemy(e));
    this.boss = this.enemies.find((e) => e.kind === 'boss') || null;
    this.bossPointer = null; // auditoría 4.0: «el jefe está por allí» al apuntar (se crea en update() cuando hay jefe)

    this.slingshot = new Slingshot(this, {
      onLaunch: (bird, vx, vy, from) => this.onLaunch(bird, vx, vy, from),
      showTrajectory: this.settings.showTrajectory !== false,
      // niveles tutoriales: goma más suave para que un tiro "a tope" no pase por encima de la torre
      speedScale: this.level.launchScale || 1,
    });

    // pájaros esperando junto al tirachinas
    this.birdQueue = this.level.birds.slice();
    // [MODO ENTRENAMIENTO] pájaros variados (los desbloqueados) y potenciador "pájaro extra"
    if (this.isTraining) {
      const unlocked = (SaveManager.get().birds.unlocked || ['red']).filter((id) => BIRDS.some((b) => b.id === id));
      this.trainingBirdPool = unlocked.length ? unlocked : ['red'];
      this.trainingBirdIdx = 0;
      this.birdQueue = [];
      for (let i = 0; i < 3; i++) this.birdQueue.push(this.nextTrainingBirdId());
    } else this.useExtraBirdPowerup();
    // [/MODO ENTRENAMIENTO]
    this.birdQueue.forEach((id, i) => {
      const b = new Bird(this, id, 0, 0);
      this.waitingBirds.push(b);
      this.placeWaiting(b, i, false);
    });

    this.hud = new HUD(this, {
      // 4.0: los ids internos de los modos ('T-10', 'L-kraken'…) no se enseñan
      levelId: this.modeDef && !this.ascended ? '' : this.level.id,
      levelName: this.level.name,
      thresholds: this.level.starThresholds,
      onPause: () => this.openPause(),
    });
    this.hud.setBirds(this.birdQueue);
    if (this.isTraining) this.setupTrainingHud(); // [MODO ENTRENAMIENTO]

    // 4.0: mezcla matemática del nivel o del mundo (level.math / world.math): factor oculto «7 × ? = 56»
    const math = this.isTraining ? {} : { ...(this.world.math || {}), ...(this.level.math || {}) };
    this.qgen = new QuestionGenerator({
      // [MODO ENTRENAMIENTO] entrenamiento y modo libre nunca tienen cuenta atrás (experto → difícil)
      difficulty: this.isTraining && this.settings.difficulty === 'experto' ? 'dificil' : this.settings.difficulty,
      tables: this.trainingTables() || this.level.tables || this.world.tables,
      hidden: Number(math.hidden) || 0,
      factorMin: math.factorMin,
      factorMax: math.factorMax,
      maxTable: this.settings.maxTable,
      mode: this.mode, // campaña: tablas del nivel + repaso según la dificultad
      statsTracker: { getByFact: () => SaveManager.get().stats.byFact },
    });
    this.questionPanel = new QuestionPanel(this, { onAnswer: (r) => this.onAnswer(r) });

    // ---- entrada
    this.input.on('pointerdown', (p) => this.onPointerDown(p));
    this.input.on('pointermove', (p) => this.onPointerMove(p));
    this.input.on('pointerup', () => this.endCamDrag());
    this.input.on('pointerupoutside', () => this.endCamDrag());
    if (this.input.keyboard) {
      this.input.keyboard.on('keydown-ESC', () => (this.paused ? this.closePause() : this.openPause()));
      this.input.keyboard.on('keydown-P', () => (this.paused ? this.closePause() : this.openPause()));
      this.input.keyboard.on('keydown-SPACE', () => this.tryAbility());
    }

    this.events.once('shutdown', () => this.cleanup());
    // todos los sistemas reciben create() con la escena ya montada
    this.systems.call('create', this, this.level);
    Transitions.enter(this);
    // 4.0: si el tema del mundo/nivel aún no está registrado (audio/v4w*.js), suena el de respaldo
    const theme = this.level.music || this.world.music;
    AudioManager.playMusic(AudioManager.hasMusic(theme) ? theme : this.world.musicFallback || 'forest');
    if (this.modeDef && typeof this.modeDef.onStart === 'function') {
      try {
        this.modeDef.onStart(this);
      } catch (e) {
        console.error('[Game] onStart del modo', this.mode, e);
      }
    }
    this.playIntro();
  }

  cleanup() {
    this.questionPanel && this.questionPanel.destroyNow();
    this.tweens.killAll();
    // EXPANSIÓN 2.0
    (this.enemies || []).forEach((e) => e.detachBehaviors && e.detachBehaviors());
    if (this.systems) this.systems.destroy();
    try {
      this.matter.world.engine.timing.timeScale = 1;
    } catch (e) {
      /* escena cerrada */
    }
  }

  // ---------------------------------------------------------------------------
  // EXPANSIÓN 2.0: creación de enemigos / refuerzos
  // ---------------------------------------------------------------------------
  /** Crea un enemigo o jefe a partir de una entrada de nivel (no lo añade a this.enemies) */
  createEnemy(def) {
    const e = def.type === 'boss' ? createBoss(this, def) : new Enemy(this, def);
    // los jefes de BossBase reciben los ganchos del bus (su update lo llama el bucle de enemigos)
    if (e.cfg && typeof e.playIntro === 'function') this.systems.add(busAdapter(e), { priority: 100, name: `boss:${e.bossType}` });
    this.systems.call('onEnemySpawn', e);
    // 4.0: primer avistamiento para el bestiario del álbum (progression/Album.js)
    if (!this.isTraining) EventBus.emit('enemy:spawned', { type: e.type, variant: e.variant || 'normal', bossType: e.bossType || null, levelId: this.level && this.level.id });
    return e;
  }

  /** Lo llama Destruction.killEnemy */
  onEnemyKilled(enemy) {
    this.kills = (this.kills || 0) + 1;
    // 4.0: las variantes (élite, legendaria, ascendida) dan unas monedas extra al caer
    const bonus = enemy && enemy.variantDef ? enemy.variantDef.coinBonus || 0 : 0;
    if (bonus > 0 && !this.isTraining) this.api.addLevelCoins(bonus, enemy.x, enemy.y - enemy.radius);
    this.systems.call('onEnemyKilled', enemy);
  }

  /** Añade pájaros a la cola (refuerzos de jefe, sistemas): entran saltando desde la izquierda */
  addBirds(ids = []) {
    for (const id of ids) {
      const b = new Bird(this, id, -80, GROUND_Y - 30);
      b.sprite.y = GROUND_Y - b.radius + 2;
      this.waitingBirds.push(b);
      this.birdQueue.push(id);
      this.placeWaiting(b, this.waitingBirds.length - 1, true);
    }
    this.hud.setBirds(this.birdQueue);
  }

  /**
   * AYUDA SUAVE (3.0): tras 2 derrotas seguidas en el mismo nivel, un pájaro de refuerzo en el siguiente
   * intento (y en los demás hasta ganarlo). No castiga a nadie y no cambia estrellas ni premios. No se
   * aplica a los desafíos de pájaros contados (kind 'challenge', level.challenge) ni fuera de campaña/secretos.
   */
  giveComebackBird() {
    const L = this.level;
    if ((this.mode !== 'campaign' && this.mode !== 'secret') || L.kind === 'challenge' || L.challenge || (LOSS_RUN.get(L.id) || 0) < 2) return false;
    const id = (Array.isArray(L.birds) && L.birds[0]) || 'red';
    this.addBirds([id]);
    this.comebackBird = id;
    Toast.show(this, '¡Ánimo! Un pájaro de refuerzo para ayudarte', { color: COLORS.primary, icon: 'icon_heart', duration: 2400, y: 200 });
    return true;
  }

  // ---------------------------------------------------------------------------
  // Escenario
  // ---------------------------------------------------------------------------
  createBackground() {
    // cielo base (por si el fondo no cubre)
    this.add.rectangle(0, 0, GAME_W, GAME_H, COLORS.sky).setOrigin(0).setScrollFactor(0).setDepth(DEPTHS.bgFar);
    // fondo generado con escala "cover" y parallax 0.3. Se escala para cubrir TODO el ancho que
    // recorre el parallax (sin copias en espejo: la costura espejada se veía como un objeto simétrico).
    // Si la imagen es estrecha se recorta arriba/abajo (más arriba, que es cielo; abajo lo tapa el suelo).
    // EXPANSIÓN 2.0: fondo por nivel (level.bg, p.ej. 'bg_w7_castillo') con respaldo procedural
    const want = this.level.bg || this.world.bg;
    if (this.level.bg) PlaceholderFactory.ensure(this, want);
    const key = this.textures.exists(want) ? want : 'bg_world1';
    const src = this.textures.get(key).getSourceImage();
    const needW = GAME_W + MAX_SCROLL_X * 0.3 + 20;
    const scale = Math.max(GAME_H / src.height, needW / src.width);
    const extraH = src.height * scale - GAME_H;
    // 3.0: referencias para ScenerySystem (transiciones, variantes): this.bgImage / this.bgKey
    this.bgKey = key;
    this.bgImage = this.add.image(0, -extraH * 0.6, key).setOrigin(0).setScale(scale).setScrollFactor(0.3).setDepth(DEPTHS.bg);
    // nubes procedurales con parallax y deriva lenta
    this.clouds = [];
    for (let i = 0; i < 6; i++) {
      const c = this.add
        .image(Phaser.Math.Between(0, WORLD_W), Phaser.Math.Between(60, 300), 'fx_cloud')
        .setScrollFactor(0.5)
        .setDepth(DEPTHS.clouds)
        .setAlpha(Phaser.Math.FloatBetween(0.55, 0.9))
        .setScale(Phaser.Math.FloatBetween(0.6, 1.3));
      c.speed = Phaser.Math.FloatBetween(4, 14);
      this.clouds.push(c);
    }
  }

  createGround() {
    const wantG = this.level.ground || this.world.ground;
    if (this.level.ground) PlaceholderFactory.ensure(this, wantG);
    const key = this.textures.exists(wantG) ? wantG : 'ground_world1';
    // la línea del borde del césped (y≈24 en la textura) coincide con GROUND_Y
    // 3.0: referencia para ScenerySystem (this.groundSprite)
    this.groundSprite = this.add
      .tileSprite(0, GROUND_Y - 24, WORLD_W, WORLD_H - GROUND_Y + 24, key)
      .setOrigin(0)
      .setDepth(DEPTHS.ground);
    this.groundBody = this.matter.add.rectangle(WORLD_W / 2, GROUND_Y + 100, WORLD_W + 3000, 200, {
      isStatic: true,
      friction: 1,
      frictionStatic: 2,
      restitution: 0.05,
      label: 'ground',
    });
    this.groundBody.mbEntity = { kind: 'ground', dead: false };
  }

  placeWaiting(bird, i, animate = true) {
    // separación fija (≈ un diámetro): ya no se amontonan. Con muchos pájaros la cola sigue
    // fuera de la pantalla por la izquierda (el HUD ya muestra cuántos quedan)
    const step = 62;
    const x = SLING_X - 92 - i * step;
    bird.sprite.setDepth(DEPTHS.birdsWaiting - i * 0.01);
    const y = GROUND_Y - bird.radius + 2;
    bird.homeX = x;
    if (!animate) {
      bird.sprite.setPosition(x, y);
      return;
    }
    this.hop(bird.sprite, x, y, 360);
  }

  /** Salto en arco de un sprite hasta (x, y) */
  hop(sprite, x, y, duration = 450, height = 70, onComplete) {
    const sx = sprite.x,
      sy = sprite.y;
    const p = { t: 0 };
    this.tweens.add({
      targets: p,
      t: 1,
      duration,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        sprite.x = Phaser.Math.Linear(sx, x, p.t);
        sprite.y = Phaser.Math.Linear(sy, y, p.t) - Math.sin(p.t * Math.PI) * height;
      },
      onComplete,
    });
  }

  // ---------------------------------------------------------------------------
  // Intro: paseo de cámara por la estructura
  // ---------------------------------------------------------------------------
  playIntro() {
    const cam = this.cameras.main;
    // EXPANSIÓN 2.0: los jefes de BossBase tienen su propia intro cinemática
    if (this.boss && typeof this.boss.playIntro === 'function') {
      this.introTween = null;
      this.boss.playIntro(() => {
        if (this.state !== STATES.INTRO) return;
        this.introTween = this.tweens.add({ targets: cam, scrollX: AIM_SCROLL_X, duration: 1100, delay: 200, ease: 'Sine.easeInOut', onComplete: () => this.endIntro() });
      });
      return;
    }
    this.introTween = this.tweens.chain({
      targets: cam,
      tweens: [
        { scrollX: MAX_SCROLL_X, duration: 1300, delay: 500, ease: 'Sine.easeInOut' },
        { scrollX: AIM_SCROLL_X, duration: 1100, delay: 700, ease: 'Sine.easeInOut' },
      ],
      onComplete: () => this.endIntro(),
    });
  }

  endIntro() {
    if (this.state !== STATES.INTRO) return;
    if (this.introTween) this.introTween.stop();
    if (this.boss && typeof this.boss.skipIntro === 'function') {
      this.boss.skipIntro();
      this.tweens.killTweensOf(this.cameras.main);
    }
    this.cameras.main.scrollX = AIM_SCROLL_X;
    this.state = STATES.RESOLVE;
    // el objetivo del nivel se muestra como subtítulo de la primera pregunta
    const txt = this.level.objective && this.level.objective.text ? this.level.objective.text : '¡Derriba a todos los gremlins!';
    const sep = /[.!?]$/.test(txt.trim()) ? ' ' : '. '; // sin "¡TNT!." duplicado
    // [MODO ENTRENAMIENTO] subtítulo propio
    if (this.isTraining) {
      const sub = this.mode === 'training' ? `¡Vamos a practicar la tabla del ${this.table}!` : '¡Practica sin prisa, tienes pájaros sin fin!';
      this.time.delayedCall(200, () => this.askQuestion({ subtitle: sub }));
      return;
    }
    // [/MODO ENTRENAMIENTO]
    this.giveComebackBird();
    this.time.delayedCall(200, () => this.askQuestion({ subtitle: `${txt.trim()}${sep}¡Resuelve para empezar!` }));
  }

  // ---------------------------------------------------------------------------
  // Preguntas
  // ---------------------------------------------------------------------------
  askQuestion(opts = {}) {
    if (this.state === STATES.WIN || this.state === STATES.LOSE) return;
    // si el último gremlin cayó durante el paseo de cámara, se gana sin otra pregunta
    if (this.cleared()) return this.checkWinSoon();
    this.state = STATES.QUESTION;
    // EXPANSIÓN 2.0: restricciones de sistemas/jefes (p.ej. una fase que solo pregunta la tabla del 7)
    const cons = this.systems.constraints();
    let qopts = opts;
    if (cons) {
      qopts = { ...opts, ...cons };
      if (cons.tables && opts.table != null && !cons.tables.includes(opts.table)) delete qopts.table;
    }
    const q = this.qgen.next(qopts);
    this.currentQ = q;
    const isBoss = this.boss && !this.boss.dead;
    const bossSub = isBoss ? (this.boss.questionSubtitle ? this.boss.questionSubtitle() : '¡Acierta para lanzar un golpe matemático!') : null;
    this.questionPanel.show(q, {
      streak: this.streak,
      timeLimitMs: q.timeLimitMs,
      subtitle: opts.subtitle || (isBoss ? bossSub : opts.retry ? '¡Otra de la misma tabla!' : undefined),
    });
    this.addHintButton(); // [MODO ENTRENAMIENTO] potenciador "Pista" (si hay en el inventario)
    this.systems.call('onQuestion', q);
  }

  onAnswer({ value, correct, ms, q, timeout }) {
    Cuenta.apunta({ q, value, ms, timeout }); // [web]
    SaveManager.recordAnswer({ a: q.a, b: q.b, correct, ms, mode: this.mode, table: q.table });
    // [MODO ENTRENAMIENTO] la tabla preguntada se guarda en el registro (para el CSV) y en el
    // resumen de la sesión. Si SaveManager no la guarda, se añade al último registro (sin
    // escribir otra vez: se persiste en el siguiente guardado).
    try {
      const list = SaveManager.get().stats.answers;
      const last = list[list.length - 1];
      if (last && last.a === q.a && last.b === q.b && last.table == null) last.table = q.table;
    } catch (e) {
      /* sin estadísticas */
    }
    if (this.isTraining) {
      this.trainingLog.push({ a: q.a, b: q.b, correct, ms });
      this.updateTrainingCounter();
    }
    // [/MODO ENTRENAMIENTO]
    this.qgen.report(q.a, q.b, correct);
    // potenciador "Escudo de racha": un fallo con racha ≥ 3 no la rompe (se gasta uno)
    const shielded = !correct && this.streak >= 3 && this.consumePowerup('shield');
    EventBus.emit('answer', { a: q.a, b: q.b, correct, ms, table: q.table, mode: this.mode, shielded, hidden: !!q.hidden });

    if (correct) {
      this.correctCount++;
      this.streak++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      const pts = SCORE.correct + (ms < 3000 ? SCORE.fastBonus : 0) + Math.min(this.streak, 10) * SCORE.streakBonus;
      this.addScore(pts, SLING_X, GROUND_Y - 260, { color: '#2ECC71', size: 34 });
      this.hud.setStreak(this.streak);
      if (this.streak === 3) Toast.show(this, '¡Racha de 3! Disparo potenciado', { color: COLORS.primary, icon: 'icon_bolt', duration: 1400 });
      this.systems.call('onAnswer', { correct: true, q, ms, streak: this.streak, value, timeout: !!timeout, shielded: false });
      // jefe: golpe matemático
      if (this.boss && !this.boss.dead) return this.bossStrike(this.streak >= 3);
      this.loadNextBird(this.streak >= 3);
    } else {
      this.wrongCount++;
      if (shielded) {
        Toast.show(this, `¡Escudo! Tu racha de ${this.streak} sigue viva`, { color: COLORS.blue, icon: 'icon_heart', duration: 1500, y: 200 });
      } else {
        this.streak = 0;
        this.hud.setStreak(0);
      }
      this.systems.call('onAnswer', { correct: false, q, ms, streak: this.streak, value, timeout: !!timeout, shielded });
      this.state = STATES.EXPLAIN;
      this.explanation = new ExplanationOverlay(this, q, {
        chosen: timeout || q.hidden ? null : value, // 4.0: en el factor oculto la opción elegida no es un producto
        onDone: () => {
          this.explanation = null;
          this.askQuestion({ table: q.table, retry: true });
        },
      });
    }
  }

  /** Golpe matemático: la cámara va al jefe para que se vea el rayo y después vuelve */
  bossStrike(powered) {
    this.state = STATES.RESOLVE;
    const boss = this.boss;
    this.panTo(boss.x - GAME_W * 0.6, 550, () => {
      if (this.state === STATES.WIN || this.state === STATES.LOSE) return;
      if (!boss.dead && boss.mathStrike()) this.destruction.killEnemy(boss);
      const next = () => {
        if (this.state === STATES.WIN || this.state === STATES.LOSE) return;
        // INTEGRACIÓN 2.0: si el jefe está en su secuencia de derrota, esperar (la cámara no se va)
        if (this.boss && this.boss.defeating) return this.time.delayedCall(250, next);
        if (this.enemies.every((e) => e.dead)) return this.checkWinSoon();
        this.loadNextBird(powered);
      };
      this.time.delayedCall(900, next);
    });
  }

  // ---------------------------------------------------------------------------
  // Carga del tirachinas y lanzamiento
  // ---------------------------------------------------------------------------
  loadNextBird(powered) {
    if (this.cleared()) return this.checkWinSoon();
    if (!this.waitingBirds.length) return this.resolveTurn();
    const bird = this.waitingBirds.shift();
    this.birdQueue.shift();
    if (this.isTraining) this.trainingTopUp(); // [MODO ENTRENAMIENTO] pájaros ilimitados
    this.hud.setBirds(this.birdQueue);
    this.state = STATES.AIM;
    this.panTo(AIM_SCROLL_X, 500);
    // salto al tirachinas
    bird.sprite.setDepth(DEPTHS.bird);
    this.hoppingBird = bird;
    this.hop(bird.sprite, this.slingshot.rest.x, this.slingshot.rest.y, 480, 120, () => {
      if (this.hoppingBird === bird) this.hoppingBird = null;
      if (this.state !== STATES.AIM) return;
      this.slingshot.load(bird);
      bird.setPowered(!!powered);
      this.slingshot.enable();
      // 3.0: gancho de inicio de turno (pájaro cargado, el jugador puede apuntar). turn = 1, 2, 3…
      this.systems.call('onAimStart', bird, (this.shotsFired || 0) + 1);
    });
    // el resto avanza en la cola
    this.waitingBirds.forEach((b, i) => this.placeWaiting(b, i, true));
  }

  onLaunch(bird, vx, vy, from) {
    this.state = STATES.FLIGHT;
    this.shotsFired = (this.shotsFired || 0) + 1;
    Cuenta.lanza(bird.id); // [web]
    // la estela del disparo anterior desaparece
    this.trailDots.forEach((d) => this.tweens.add({ targets: d, alpha: 0, duration: 400, onComplete: () => d.destroy() }));
    this.trailDots = [];
    bird.launch(vx, vy, from.x, from.y);
    this.currentBird = bird;
    this.flightStart = this.gameTime;
    this.quietSince = 0;
    this.destruction.wakeAll();
    if (!this.abilityHintShown && bird.ability !== 'none') {
      this.abilityHintShown = true;
      Toast.show(this, `¡Toca la pantalla para usar ${bird.def.abilityName}!`, { color: COLORS.blue, duration: 1500, y: 200 });
    }
  }

  /** Pájaros extra creados durante el vuelo (Trío) */
  registerExtraBird(child) {
    /* ya se añaden a flyingBirds en Bird.launch */
  }

  onBirdFinished(bird) {
    /* el fin de turno se evalúa en update() */
  }

  tryAbility() {
    if (this.state !== STATES.FLIGHT || this.paused) return false;
    const b = this.currentBird;
    if (!b || b.state !== 'flying' || b.abilityUsed) return false;
    return b.activateAbility();
  }

  addTrailDot(x, y, color) {
    const big = this.trailDots.length % 3 === 0;
    const d = this.add
      .image(x, y, 'trajectory_dot')
      .setDepth(DEPTHS.trajectory)
      .setScale(big ? 0.55 : 0.32)
      .setAlpha(0.9)
      .setTint(color || 0xffffff);
    this.trailDots.push(d);
    if (this.trailDots.length > 80) this.trailDots.shift().destroy();
  }

  // ---------------------------------------------------------------------------
  // Entrada
  // ---------------------------------------------------------------------------
  isUiBlocking(p) {
    const hits = this.input.hitTestPointer(p);
    return hits.some((o) => o.isUi || (o.parentContainer && o.parentContainer.isUi));
  }

  onPointerDown(p) {
    AudioManager.unlock();
    if (this.paused || this.isUiBlocking(p)) return;
    if (this.state === STATES.INTRO) {
      this.endIntro();
      return;
    }
    if (this.state === STATES.FLIGHT) {
      this.tryAbility();
      return;
    }
    // al apuntar: arrastrar lejos del tirachinas mueve la cámara para "echar un vistazo"
    if (this.state === STATES.AIM && !this.slingshot.dragging) {
      if (this.peekReturn) this.peekReturn.remove(false);
      this.peekReturn = null;
      this.tweens.killTweensOf(this.cameras.main);
      this.camDrag = { x: p.x, scroll: this.cameras.main.scrollX };
    }
  }

  onPointerMove(p) {
    if (!this.camDrag || !p.isDown || this.slingshot.dragging) {
      if (this.slingshot.dragging && this.camDrag) {
        this.camDrag = null;
        this.panTo(AIM_SCROLL_X, 250);
      }
      return;
    }
    const cam = this.cameras.main;
    cam.scrollX = Phaser.Math.Clamp(this.camDrag.scroll - (p.x - this.camDrag.x), 0, MAX_SCROLL_X);
  }

  /** Al soltar tras "echar un vistazo", la cámara vuelve sola al tirachinas */
  endCamDrag() {
    if (!this.camDrag) return;
    this.camDrag = null;
    if (this.peekReturn) this.peekReturn.remove(false);
    this.peekReturn = this.time.delayedCall(1200, () => {
      this.peekReturn = null;
      if (this.state === STATES.AIM && !this.camDrag && this.cameras.main.scrollX !== AIM_SCROLL_X) this.panTo(AIM_SCROLL_X, 600);
    });
  }

  panTo(x, duration = 800, onComplete) {
    const cam = this.cameras.main;
    this.tweens.killTweensOf(cam);
    this.tweens.add({ targets: cam, scrollX: Phaser.Math.Clamp(x, 0, MAX_SCROLL_X), duration, ease: 'Sine.easeInOut', onComplete });
  }

  // ---------------------------------------------------------------------------
  // Bucle por frame
  // ---------------------------------------------------------------------------
  update(_loopTime, delta) {
    if (this.paused) return;
    if (this.boss && !this.bossPointer) this.bossPointer = new BossPointer(this);
    if (this.bossPointer) this.bossPointer.update();
    this.gameTime += delta;
    const time = this.gameTime;

    // Física con paso fijo de 1/60 s y acumulador: simulación en tiempo real aunque los FPS
    // bajen (máx. 5 pasos por frame para no entrar en espiral) y determinista para la trayectoria.
    this.physAcc = Math.min((this.physAcc || 0) + delta, PHYS.fixedDelta * 5);
    while (this.physAcc >= PHYS.fixedDelta) {
      // bloques cinemáticos (EXPANSIÓN 2.0): posición en función del tiempo de simulación
      if (this.movers.length) for (const m of this.movers) m.stepMover(this.physTime);
      this.inPhysicsStep = true;
      this.matter.world.step(PHYS.fixedDelta);
      this.inPhysicsStep = false;
      this.physTime += PHYS.fixedDelta;
      this.physAcc -= PHYS.fixedDelta;
      this.destruction.processQueue();
      this.api.flush();
    }

    // sincronizar sprites y limpiar entidades eliminadas / fuera del mundo
    for (const b of this.blocks) {
      if (b.dead) continue;
      b.sync();
      if (b.y > WORLD_H + 200 || b.x < -200 || b.x > WORLD_W + 200) b.destroy();
    }
    if (this.blocks.some((b) => b.dead)) {
      this.blocks = this.blocks.filter((b) => !b.dead);
      if (this.movers.length) this.movers = this.movers.filter((b) => !b.dead);
    }
    for (const e of this.enemies) e.update(time, delta);
    if (this.enemies.some((e) => e.dead)) this.enemies = this.enemies.filter((e) => !e.dead);
    for (const b of this.flyingBirds) b.update(time, delta);
    if (this.flyingBirds.some((b) => b.state === 'done')) this.flyingBirds = this.flyingBirds.filter((b) => b.state !== 'done');

    // pájaros en espera: pequeños saltitos de impaciencia
    if (Math.random() < 0.006 && this.waitingBirds.length && this.state !== STATES.FLIGHT) {
      const b = Phaser.Utils.Array.GetRandom(this.waitingBirds);
      if (!this.tweens.isTweening(b.sprite)) {
        this.tweens.add({ targets: b.sprite, y: b.sprite.y - 18, duration: 160, yoyo: true, ease: 'Quad.easeOut' });
      }
    }

    // nubes
    for (const c of this.clouds) {
      c.x += (c.speed * delta) / 1000;
      if (c.x > WORLD_W + 200) c.x = -200;
    }

    this.hud.update();
    this.questionPanel.update(delta);
    // EXPANSIÓN 2.0
    this.zones.update(delta);
    this.systems.call('update', time, delta);

    if (this.state === STATES.FLIGHT) this.updateFlight(time);
  }

  /** ¿Está todo (casi) quieto? */
  isWorldQuiet() {
    for (const b of this.blocks) {
      const body = b.body;
      // INTEGRACIÓN 2.0: los bloques estáticos/cinemáticos (plataformas móviles) no cuentan
      if (body.isSleeping || body.isStatic) continue;
      if (body.speed > PHYS.quietSpeed || Math.abs(body.angularVelocity) > PHYS.quietAngular) return false;
    }
    for (const e of this.enemies) {
      const body = e.body;
      if (body.isSleeping) continue;
      if (body.speed > PHYS.quietSpeed * 1.5) return false;
    }
    return true;
  }

  updateFlight(time) {
    const cam = this.cameras.main;
    // la cámara sigue al pájaro principal mientras vuela
    const lead = this.flyingBirds.find((b) => b === this.currentBird) || this.flyingBirds[0];
    if (lead && !this.tweens.isTweening(cam)) {
      const target = Phaser.Math.Clamp(lead.x - GAME_W * 0.38, 0, MAX_SCROLL_X);
      cam.scrollX += (target - cam.scrollX) * 0.08;
    }

    if (this.cleared()) return this.checkWinSoon();

    const birdsDone = this.flyingBirds.length === 0;
    const elapsed = time - this.flightStart;
    if (birdsDone) {
      if (this.isWorldQuiet()) {
        if (!this.quietSince) this.quietSince = time;
      } else this.quietSince = 0;
    }
    if ((birdsDone && this.quietSince && time - this.quietSince > 500) || elapsed > PHYS.flightTimeoutMs) {
      // pájaros que sigan rodando al agotar el tiempo se retiran
      this.flyingBirds.forEach((b) => b.finish(true));
      this.resolveTurn();
    }
  }

  resolveTurn() {
    if (this.state === STATES.WIN || this.state === STATES.LOSE || this.state === STATES.RESOLVE) return;
    this.state = STATES.RESOLVE;
    this.currentBird = null;
    if (this.cleared()) return this.checkWinSoon();
    // EXPANSIÓN 2.0: los sistemas/jefes pueden pedir un "interludio" ({waitMs, focusX}) para mostrar
    // algo (un ataque avisado del jefe…) antes de volver al tirachinas
    const inter = this.systems.call('onTurnResolved').filter((r) => r && r.waitMs > 0);
    if (inter.length) {
      const wait = Math.max(...inter.map((r) => r.waitMs));
      const f = inter.find((r) => r.focusX != null);
      if (f) this.panTo(f.focusX, 500);
      this.time.delayedCall(wait, () => this.continueAfterTurn());
      return;
    }
    this.continueAfterTurn();
  }

  continueAfterTurn() {
    if (this.state !== STATES.RESOLVE) return;
    if (this.cleared()) return this.checkWinSoon();
    // INTEGRACIÓN 2.0: no mover la cámara en mitad de la secuencia de derrota de un jefe
    if (this.boss && this.boss.defeating) {
      this.time.delayedCall(250, () => this.continueAfterTurn());
      return;
    }
    if (this.isTraining && this.waitingBirds.length === 0) this.trainingTopUp(); // [MODO ENTRENAMIENTO]
    if (this.waitingBirds.length === 0) {
      // EXPANSIÓN 2.0: refuerzos (p.ej. regla de jefes de BossBase) antes de dar la partida por perdida
      const extra = this.systems.collectArrays('onOutOfBirds');
      if (extra.length) {
        this.addBirds(extra);
        this.panTo(AIM_SCROLL_X, 900, () => this.askQuestion());
        return;
      }
      // último pájaro gastado: pequeña espera por si algo cae todavía
      this.time.delayedCall(900, () => {
        if (this.cleared()) this.win();
        else this.lose();
      });
      return;
    }
    this.panTo(AIM_SCROLL_X, 900, () => this.askQuestion());
  }

  /**
   * 3.0 (secrets): OBJETIVO PROPIO del nivel. Un sistema puede implementar objectiveMet() → true | false
   * (p.ej. los niveles de TESORO de ChallengeSystem: «encuentra todos los cofres»). El primero que conteste
   * manda; null = nadie opina y vale la regla de siempre (no quedan enemigos).
   */
  customObjective() {
    const r = this.systems.call('objectiveMet').find((v) => v === true || v === false);
    return r === undefined ? null : r;
  }

  /** ¿Nivel resuelto? Objetivo propio si lo hay; si no, que no queden enemigos. */
  cleared() {
    const c = this.customObjective();
    return c == null ? this.enemies.length === 0 : c;
  }

  checkWinSoon() {
    if (this.isTraining) return this.trainingRespawn(); // [MODO ENTRENAMIENTO] nunca se "gana"
    if (this.winPending || this.state === STATES.WIN || this.state === STATES.LOSE) return;
    if (this.customObjective() === false) return; // 3.0: con objetivo propio sin cumplir no se gana aunque no queden enemigos
    this.winPending = true;
    this.slingshot.disable();
    // esperar a que se asiente un poco (los bloques que caen aún suman puntos)
    this.time.delayedCall(1400, () => this.win());
  }

  // ---------------------------------------------------------------------------
  // Puntuación
  // ---------------------------------------------------------------------------
  addScore(points, x, y, style = {}) {
    if (!points) return;
    this.score += Math.round(points);
    this.hud.setScore(this.score);
    if (x != null) this.destruction.floatText(x, y, `+${Math.round(points).toLocaleString('es-ES')}`, style);
    this.systems.call('onScore', points, x, y);
  }

  computeStars(score) {
    const t = this.level.starThresholds || [0, 0, 0];
    let stars = 1; // ganar siempre da al menos 1 estrella
    if (score >= t[1]) stars = 2;
    if (score >= t[2]) stars = 3;
    return stars;
  }

  // ---------------------------------------------------------------------------
  // Fin de nivel
  // ---------------------------------------------------------------------------
  win() {
    if (this.isTraining) return this.trainingRespawn(); // [MODO ENTRENAMIENTO]
    if (this.state === STATES.WIN) return;
    // EXPANSIÓN 2.0: un sistema puede pedir esperar (secuencia de derrota de un jefe…)
    if (!this.systems.canWin()) {
      this.time.delayedCall(250, () => this.win());
      return;
    }
    this.state = STATES.WIN;
    this.questionPanel.destroyNow();
    this.slingshot.disable();
    const loaded = this.slingshot.bird || this.hoppingBird;
    const birdsLeft = this.waitingBirds.length + (loaded ? 1 : 0);
    const bonusBirds = [...this.waitingBirds];
    if (loaded) bonusBirds.unshift(loaded);
    this.panTo(0, 600);

    Toast.show(this, '¡Nivel superado!', { color: COLORS.ok, icon: 'icon_star', duration: 1400 });
    AudioManager.play('victory');

    // los pájaros que esperaban fuera de la pantalla se acercan para celebrar (fila compacta visible)
    const nw = this.waitingBirds.length;
    const stepC = nw > 1 ? Math.min(62, (SLING_X - 92 - 40) / (nw - 1)) : 62;
    this.waitingBirds.forEach((b, i) => {
      const x = SLING_X - 92 - i * stepC;
      if (Math.abs(b.sprite.x - x) > 1) this.hop(b.sprite, x, b.sprite.y, 360, 40);
    });

    // bonus por pájaro sobrante, uno a uno
    let delay = 700;
    let clamped = 0; // etiquetas desplazadas para no salirse por la izquierda: se apilan hacia arriba
    bonusBirds.forEach((b) => {
      this.time.delayedCall(delay, () => {
        this.tweens.add({ targets: b.sprite, y: b.sprite.y - 60, duration: 200, yoyo: true, ease: 'Quad.easeOut' });
        this.destruction.burst('star', b.sprite.x, b.sprite.y, 6);
        // el texto (~170 px de ancho) no debe salirse por el borde izquierdo de la pantalla
        const minX = this.cameras.main.scrollX + 110;
        const fx = Math.max(b.sprite.x, minX);
        const dy = fx !== b.sprite.x ? 40 + 46 * clamped++ : 0;
        this.addScore(SCORE.birdLeft, fx, b.sprite.y - 70 - dy, { color: '#FFC93C', size: 40 });
        AudioManager.play('coin');
      });
      delay += 450;
    });

    this.time.delayedCall(delay + 700, () => this.finishWin(birdsLeft));
  }

  finishWin(birdsLeft) {
    const stars = this.computeStars(this.score);
    const key = this.level.id;
    let isNewBest = false;
    let prevStars = 0;
    const firstClear = this.mode === 'secret' ? !SecretLevels.isCompleted(this.secretId) : !SaveManager.get().progress.levels[key] || !SaveManager.get().progress.levels[key].done;
    // EXPANSIÓN 2.0: resultado que los sistemas pueden ampliar en onWin (monedas extra, recompensas…)
    const result = {
      worldId: this.worldId,
      levelIndex: this.levelIndex,
      levelId: key,
      mode: this.mode,
      challengeId: this.challengeId,
      stars,
      score: this.score,
      birdsLeft,
      firstClear,
      coins: 0, // [web] lo que paga el nivel lo dice la cuenta
      rewards: [],
      extra: {},
      bossType: this.boss ? this.boss.bossType || null : null,
      // 4.0: datos para los modos, el álbum y el perfil
      timeMs: Math.round(this.gameTime || 0),
      correct: this.correctCount,
      wrong: this.wrongCount,
      bestStreak: this.bestStreak,
      shots: this.shotsFired || 0,
      kills: this.kills || 0,
      ascended: !!this.ascended,
      run: this.run,
    };
    if (this.modeDef) {
      let fc = false;
      try {
        fc = !!(this.modeDef.firstClear && this.modeDef.firstClear(this.launchData, this.level));
      } catch (e) {
        /* modo sin primera vez */
      }
      result.firstClear = fc;
    }
    // Reto opcional 'fewBirds' (7-12, 8-12…): ganar usando como mucho `value` pájaros da un premio extra.
    // Ganar SIEMPRE cuenta como nivel superado; el reto solo añade monedas y un aviso en la Victoria.
    const obj = this.level.objective;
    if (obj && obj.type === 'fewBirds' && obj.value > 0) {
      const used = this.shotsFired || 0;
      const ok = used <= obj.value;
      result.extra.fewBirds = { goal: obj.value, used, ok, bonus: ok ? FEW_BIRDS_BONUS : 0 };
      if (ok) this.api.addLevelCoins(FEW_BIRDS_BONUS); // [web] al bote
    }
    // Meta de puntos ('score': 1-6…): ganar SIEMPRE cuenta; la Victoria dice si se alcanzó la meta
    if (obj && obj.type === 'score' && obj.value > 0) result.extra.scoreGoal = { goal: obj.value, score: this.score, ok: this.score >= obj.value };
    LOSS_RUN.delete(key);
    // 3.0: recompensas de la PRIMERA vez de un nivel secreto (monedas → result.coins, resto → guardado)
    if (this.mode === 'secret') SecretLevels.applyRewards(this.secretId, result);
    this.systems.call('onWin', result);
    // 4.0: el modo recibe el resultado (puede cambiar result.coins / rewards / extra y decidir a dónde se va)
    let modeGoto = null;
    if (this.modeDef) {
      try {
        modeGoto = (this.modeDef.onWin && this.modeDef.onWin(result, this)) || null;
        if (this.onResult) this.onResult('win', result, this);
      } catch (e) {
        console.error('[Game] onWin del modo', this.mode, e);
      }
      if (result.prevStars != null) prevStars = result.prevStars;
      if (result.isNewBest != null) isNewBest = !!result.isNewBest;
    }
    const unlockedBirds = [];
    // [web] un desafío sin medalla, o la primera parte de uno legendario, no está superado
    const { challenge, legendary } = result.extra;
    const premio = Cuenta.acaba((challenge && !challenge.medal) || (legendary && !legendary.done) ? 'pierde' : 'gana', { estrellas: challenge ? challenge.medal : stars, bote: this.levelCoins, enemigos: this.kills });
    const hallado = premio.then(() => Cuenta.contar());

    if (this.mode === 'campaign') {
      SaveManager.update((s) => {
        const prev = s.progress.levels[key] || { stars: 0, best: 0, done: false };
        prevStars = prev.stars || 0;
        isNewBest = this.score > (prev.best || 0);
        s.progress.levels[key] = { stars: Math.max(prev.stars || 0, stars), best: Math.max(prev.best || 0, this.score), done: true };
        s.progress.lastPlayed = { worldId: this.worldId, levelIndex: this.levelIndex };
        // desbloqueo de pájaros por nivel superado
        for (const b of BIRDS) {
          if (b.unlock.type === 'level' && b.unlock.value === key && !s.birds.unlocked.includes(b.id)) {
            s.birds.unlocked.push(b.id);
            unlockedBirds.push(b.id);
          }
        }
      });
    } else if (this.mode === 'secret') {
      // 3.0: los niveles secretos guardan en save.secretLevels (nunca en progress.levels)
      const r = SecretLevels.complete(this.secretId, { stars, score: this.score }) || {};
      prevStars = r.prevStars || 0;
      isNewBest = !!r.isNewBest;
    }
    unlockedBirds.forEach((id) => EventBus.emit('bird:unlocked', { id }));
    EventBus.emit('level:complete', { worldId: this.worldId, levelIndex: this.levelIndex, stars, score: this.score, birdsLeft, mode: this.mode, levelId: key, ascended: !!this.ascended, timeMs: result.timeMs, firstClear: !!result.firstClear, prevStars, correct: this.correctCount, wrong: this.wrongCount });
    if (this.boss) EventBus.emit('boss:defeated', { worldId: this.worldId, levelId: key, bossType: this.boss.bossType || null, mode: this.mode, timeMs: result.timeMs, variant: this.boss.variant || 'normal', ascended: !!this.ascended });

    // 4.0: un modo puede saltarse la pantalla de Victoria (su propia pantalla de «piso superado», etc.)
    if (modeGoto && modeGoto.scene) return Transitions.go(this, modeGoto.scene, { ...modeGoto.data, premio, hallado });
    const nav = this.modeNav('win', result);

    Transitions.go(this, 'Victory', {
      ...this.launchData,
      levelId: key,
      levelName: this.level.name,
      stars,
      prevStars,
      score: this.score,
      premio, // [web] promesa: lo que paga la cuenta
      hallado, // [web] promesa: lo que dan las cosas encontradas
      birdsLeft,
      isNewBest,
      unlockedBirds,
      correct: this.correctCount,
      wrong: this.wrongCount,
      bestStreak: this.bestStreak,
      next: this.mode === 'challenge' || this.mode === 'secret' || this.modeDef ? null : getNextLevel(this.worldId, this.levelIndex),
      nav, // 4.0: botones del modo ({exit, retry, next}); null en los modos clásicos
      modeLabel: this.modeDef ? this.modeDef.label : null,
      // EXPANSIÓN 2.0
      rewards: result.rewards,
      extra: result.extra,
      levelCoins: this.levelCoins || 0,
      bossType: result.bossType,
    });
  }

  lose() {
    if (this.isTraining) return; // [MODO ENTRENAMIENTO] sin derrota
    if (this.state === STATES.WIN || this.state === STATES.LOSE) return;
    this.state = STATES.LOSE;
    this.slingshot.disable();
    AudioManager.play('defeat');
    const info = { worldId: this.worldId, levelIndex: this.levelIndex, score: this.score, enemiesLeft: this.enemies.length, mode: this.mode, levelId: this.level.id, timeMs: Math.round(this.gameTime || 0), kills: this.kills || 0, correct: this.correctCount, wrong: this.wrongCount, run: this.run };
    LOSS_RUN.set(this.level.id, (LOSS_RUN.get(this.level.id) || 0) + 1);
    this.systems.call('onLose', info);
    // 4.0: el modo recibe la derrota (y puede llevar a su propia pantalla)
    let modeGoto = null;
    if (this.modeDef) {
      try {
        modeGoto = (this.modeDef.onLose && this.modeDef.onLose(info, this)) || null;
        if (this.onResult) this.onResult('lose', info, this);
      } catch (e) {
        console.error('[Game] onLose del modo', this.mode, e);
      }
    }
    const premio = Cuenta.acaba('pierde', { bote: this.levelCoins, enemigos: this.kills }); // [web]
    const hallado = premio.then(() => Cuenta.contar());
    EventBus.emit('level:fail', info);
    const nav = this.modeNav('lose', info);
    this.time.delayedCall(900, () => {
      if (modeGoto && modeGoto.scene) return Transitions.go(this, modeGoto.scene, { ...modeGoto.data, premio, hallado });
      return Transitions.go(this, 'Defeat', {
        ...this.launchData,
        premio, // [web]
        nav,
        modeLabel: this.modeDef ? this.modeDef.label : null,
        levelId: this.level.id,
        levelName: this.level.name,
        score: this.score,
        enemiesLeft: this.enemies.length,
        extra: info.extra, // INTEGRACIÓN 2.0: p.ej. extra.challenge = {name, reason, text}
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Pausa
  // ---------------------------------------------------------------------------
  openPause() {
    if (this.paused || this.state === STATES.WIN || this.state === STATES.LOSE) return;
    this.paused = true;
    this.matter.world.pause();
    this.time.paused = true;
    // congelar también las animaciones en curso (paseos de cámara, salto del pájaro, rayo al jefe…):
    // sus onComplete cambian el estado del juego y no deben dispararse en pausa.
    // Se guardan las que estaban en marcha para reanudar solo esas (las del panel de pausa siguen vivas).
    this.pausedTweens = this.tweens.getTweens().filter((t) => t.isPlaying());
    this.pausedTweens.forEach((t) => t.pause());
    this.systems.call('onPause');
    const root = this.add.container(0, 0).setDepth(DEPTHS.modal + 50).setScrollFactor(0);
    const dim = this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x0b1630, 0.55).setScrollFactor(0).setInteractive();
    dim.isUi = true;
    root.add(dim);
    const panel = new Panel(this, GAME_W / 2, GAME_H / 2 + 20, 620, 560, { title: 'Pausa' });
    root.add(panel);
    const mk = (y, text, color, icon, fn) => {
      const b = new Button(this, 0, y, { text, width: 440, height: 100, color, drawIcon: icon, onClick: fn });
      panel.add(b);
      b.setScrollFactor(0);
    };
    mk(-130, 'Continuar', 'ok', 'play', () => this.closePause());
    mk(10, 'Reiniciar', 'primary', 'restart', () => {
      this.closePause(true);
      Transitions.go(this, 'Game', this.launchData);
    });
    mk(150, 'Salir', 'bad', 'home', () => {
      this.closePause(true);
      // [MODO ENTRENAMIENTO] se guarda la sesión y se vuelve a la pantalla de entrenamiento
      if (this.isTraining) {
        this.saveTrainingSession();
        return Transitions.go(this, 'Training', { mode: this.mode, table: this.table, tables: this.tables });
      }
      if (this.mode === 'challenge') return Transitions.go(this, 'Challenges', { challengeId: this.challengeId });
      // 4.0: los modos inyectables salen a su propia pantalla
      const nav = this.modeNav('pause');
      if (nav) return Transitions.go(this, nav.exit.scene, nav.exit.data || {});
      Transitions.go(this, 'LevelSelect', { worldId: this.worldId });
    });
    panel.popIn();
    this.pauseRoot = root;
  }

  closePause(leaving = false) {
    if (!this.paused) return;
    this.paused = false;
    this.time.paused = false;
    if (!leaving) {
      this.matter.world.resume();
      (this.pausedTweens || []).forEach((t) => t.isPaused() && t.resume());
      this.systems.call('onResume');
    }
    this.pausedTweens = null;
    if (this.pauseRoot) this.pauseRoot.destroy();
    this.pauseRoot = null;
  }

  // ===========================================================================
  // [MODO ENTRENAMIENTO] Entrenamiento ('training': una tabla) y modo libre ('free': tablas
  // elegidas, sin cuenta atrás). Pájaros ilimitados, dianas que reaparecen, sin derrota y sin
  // guardar progreso de niveles (las respuestas SÍ se registran con su modo).
  // ===========================================================================

  /** Tablas para el generador de preguntas (null = las del nivel/mundo) */
  trainingTables() {
    if (this.mode === 'training' && this.table != null) return [this.table];
    if (this.mode === 'free') {
      if (this.tables && this.tables.length) return this.tables.slice();
      const max = this.settings.maxTable === 12 ? 12 : 10;
      return Array.from({ length: max }, (_, i) => i + 1);
    }
    return null;
  }

  /** Siguiente pájaro de la cola infinita (rota entre los desbloqueados, con más rojos) */
  nextTrainingBirdId() {
    const pool = this.trainingBirdPool || ['red'];
    const id = this.trainingBirdIdx % 2 === 0 ? 'red' : pool[Math.floor(this.trainingBirdIdx / 2) % pool.length];
    this.trainingBirdIdx++;
    return id;
  }

  /** Repone la cola hasta 3 pájaros: entran saltando desde la izquierda */
  trainingTopUp() {
    while (this.waitingBirds.length < 3) {
      const id = this.nextTrainingBirdId();
      const b = new Bird(this, id, -80, GROUND_Y - 30);
      b.sprite.y = GROUND_Y - b.radius + 2;
      this.waitingBirds.push(b);
      this.birdQueue.push(id);
      this.placeWaiting(b, this.waitingBirds.length - 1, true);
    }
  }

  /** HUD: título "Entrenamiento: tabla del N", contador de aciertos y botón Terminar */
  setupTrainingHud() {
    const hud = this.hud;
    // sin barra de estrellas (no hay presión de puntuación)
    [hud.barG, hud.fill, ...(hud.starIcons || [])].forEach((o) => o && o.setVisible(false));
    let title;
    if (this.mode === 'training') title = `Entrenamiento: tabla del ${this.table}`;
    else {
      const t = this.trainingTables();
      title = t.length >= 10 ? 'Modo libre: todas las tablas' : `Modo libre: tablas ${t.join(', ')}`;
    }
    hud.levelText.setText(title);

    // contador de aciertos / errores de la sesión
    const c = this.add.container(GAME_W / 2, 84).setScrollFactor(0).setDepth(DEPTHS.hud);
    const g = this.add.graphics().setScrollFactor(0);
    g.fillStyle(0x000000, 0.25).fillRoundedRect(-200, -22, 400, 52, 26);
    g.fillStyle(COLORS.border, 1).fillRoundedRect(-204, -30, 408, 60, 30);
    g.fillStyle(COLORS.panel, 1).fillRoundedRect(-200, -26, 400, 52, 26);
    c.add(g);
    const ok = this.add.image(-170, -1, 'icon_star').setScrollFactor(0);
    ok.setScale(40 / Math.max(ok.width, ok.height));
    c.add(ok);
    this.trainingCounter = this.add
      .text(12, -2, '', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '28px', color: '#2B2D42' })
      .setOrigin(0.5)
      .setScrollFactor(0);
    c.add(this.trainingCounter);
    this.trainingCounterBox = c;
    this.updateTrainingCounter();

    // botón Terminar: por encima de la tarjeta de pregunta para poder salir en cualquier momento
    this.finishBtn = new Button(this, GAME_W - 128, 165, {
      text: 'Terminar',
      width: 200,
      height: 72,
      color: 'ok',
      fontSize: 32,
      onClick: () => this.endTraining(),
    });
    this.finishBtn.setDepth(DEPTHS.modal + 10);
  }

  updateTrainingCounter() {
    if (!this.trainingCounter) return;
    const ok = this.trainingLog.filter((r) => r.correct).length;
    const bad = this.trainingLog.length - ok;
    this.trainingCounter.setText(`Aciertos: ${ok}    Errores: ${bad}`);
    if (this.trainingCounterBox && this.trainingLog.length) {
      this.tweens.add({ targets: this.trainingCounterBox, scale: 1.08, duration: 110, yoyo: true });
    }
  }

  /** Todos los gremlins derribados: aparece otra estructura y se sigue jugando */
  trainingRespawn() {
    if (this.trainingRespawning) return;
    this.trainingRespawning = true;
    this.trainingRounds++;
    Toast.show(this, '¡Todos derribados! Llegan más gremlins...', { color: COLORS.ok, icon: 'icon_star', duration: 1400 });
    AudioManager.play('star', { index: 2 });
    this.time.delayedCall(1300, () => {
      if (!this.scene.isActive()) return;
      // fuera pájaros en vuelo y restos de la estructura anterior
      this.flyingBirds.forEach((b) => b.state !== 'done' && b.finish(true));
      this.blocks.forEach((b) => {
        if (!b.dead) {
          this.destruction.burst('dust', b.x, b.y, 3, b.mat && b.mat.dustTint);
          b.destroy();
        }
      });
      this.blocks = [];
      this.enemies = this.enemies.filter((e) => !e.dead);
      this.trainingVariant = (this.trainingVariant || 0) + 1;
      const lv = getTrainingLevel(this.trainingVariant);
      this.level.blocks = lv.blocks;
      this.level.enemies = lv.enemies;
      this.blocks = BlockFactory.createAll(this, lv.blocks);
      this.movers = this.blocks.filter((b) => b.mover);
      this.enemies = this.enemies.concat(lv.enemies.map((e) => this.createEnemy(e)));
      // periodo de gracia sin daño para que la estructura nueva se asiente (Destruction.inGrace)
      this.physTime = 0;
      this.physAcc = 0;
      // aparición suave
      [...this.blocks.map((b) => b.sprite), ...this.enemies.map((e) => e.sprite)].forEach((sp, i) => {
        if (!sp) return;
        sp.setAlpha(0);
        this.tweens.add({ targets: sp, alpha: 1, duration: 350, delay: Math.min(i * 25, 400) });
      });
      this.trainingRespawning = false;
      this.winPending = false;
      // si el turno ya estaba resuelto, siguiente pregunta (en vuelo: update() lo resolverá)
      if (this.state === STATES.RESOLVE || this.state === STATES.WIN) {
        this.state = STATES.RESOLVE;
        this.currentBird = null;
        if (this.waitingBirds.length === 0) this.trainingTopUp();
        this.panTo(AIM_SCROLL_X, 700, () => this.state === STATES.RESOLVE && this.askQuestion());
      }
    });
  }

  /** Guarda el resumen de la sesión en stats.sessions (una sola vez, si se ha respondido algo) */
  saveTrainingSession() {
    if (!this.isTraining || this.trainingSaved || !this.trainingLog.length) return;
    this.trainingSaved = true;
    const sum = StatsTracker.summarize(this.trainingLog);
    StatsTracker.recordSession({
      start: this.trainingStart,
      end: Date.now(),
      mode: this.mode,
      tables: this.trainingTables(),
      correct: sum.correct,
      wrong: sum.wrong,
      avgMs: sum.avgMs != null ? Math.round(sum.avgMs) : null,
      score: this.score,
    });
  }

  /** Botón Terminar: pausa y muestra el resumen de la sesión */
  endTraining() {
    if (!this.isTraining || this.paused || this.summaryRoot) return;
    this.paused = true;
    this.matter.world.pause();
    this.time.paused = true;
    const sum = StatsTracker.summarize(this.trainingLog);
    const root = this.add.container(0, 0).setDepth(DEPTHS.modal + 50).setScrollFactor(0);
    const dim = this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x0b1630, 0.6).setScrollFactor(0).setInteractive();
    dim.isUi = true;
    root.add(dim);
    const panel = new Panel(this, GAME_W / 2, GAME_H / 2 + 30, 900, 720, { title: '¡Buen entrenamiento!', ribbonColor: COLORS.ok });
    root.add(panel);
    const T = (x, y, str, o) => {
      const t = Theme.text(this, x, y, str, o).setScrollFactor(0);
      panel.add(t);
      return t;
    };
    T(0, -280, this.hud.levelText.text, { size: 30, style: 'heading', color: '#8A5A2B' });

    // tres tarjetas: aciertos, errores, tiempo medio
    const cards = [
      ['Aciertos', String(sum.correct), 'icon_star', COLORS.ok],
      ['Errores', String(sum.wrong), 'icon_heart', COLORS.bad],
      ['Tiempo medio', fmtSeconds(sum.avgMs), 'icon_bolt', COLORS.blue],
    ];
    cards.forEach(([label, val, icon, col], i) => {
      const x = (i - 1) * 270;
      const g = this.add.graphics().setScrollFactor(0);
      g.fillStyle(COLORS.border, 1).fillRoundedRect(x - 122, -228, 244, 170, 24);
      g.fillStyle(0xffffff, 1).fillRoundedRect(x - 116, -222, 232, 158, 20);
      g.fillStyle(col, 1).fillRoundedRect(x - 116, -222, 232, 14, { tl: 20, tr: 20, bl: 0, br: 0 });
      panel.add(g);
      if (this.textures.exists(icon)) {
        const ic = this.add.image(x - 70, -150, icon).setScrollFactor(0);
        ic.setScale(56 / Math.max(ic.width, ic.height));
        panel.add(ic);
      }
      T(x + 28, -152, val, { size: 52, style: 'heading' });
      T(x, -92, label, { size: 26, color: '#8A5A2B' });
    });

    // hechos para repasar
    T(0, -10, 'Para repasar:', { size: 34, style: 'heading', color: '#5D3A1A' });
    if (!sum.review.length) {
      T(0, 60, sum.total ? '¡Ninguna! ¡Lo has hecho genial!' : 'Todavía no has respondido ninguna pregunta.', { size: 32, color: '#1E9E54' });
    } else {
      const list = sum.review.slice(0, 8);
      const per = 4;
      list.forEach((f, i) => {
        const col = i % per;
        const rowI = Math.floor(i / per);
        const n = Math.min(per, list.length - rowI * per);
        const x = (col - (n - 1) / 2) * 190;
        const y = 50 + rowI * 76;
        const g = this.add.graphics().setScrollFactor(0);
        g.fillStyle(COLORS.border, 1).fillRoundedRect(x - 85, y - 30, 170, 60, 30);
        g.fillStyle(0xffe3e3, 1).fillRoundedRect(x - 81, y - 26, 162, 52, 26);
        panel.add(g);
        T(x, y - 2, `${f.a} × ${f.b} = ${f.a * f.b}`, { size: 28, style: 'heading', color: '#C73A3F' });
      });
    }

    const mk = (x, text, color, icon, fn) => {
      const b = new Button(this, x, 260, { text, width: 330, height: 96, color, drawIcon: icon, fontSize: 34, onClick: fn });
      panel.add(b);
      b.setScrollFactor(0);
      return b;
    };
    mk(-190, 'Seguir', 'blue', 'play', () => this.closeTrainingSummary());
    mk(190, 'Terminar', 'ok', 'next', () => {
      this.saveTrainingSession();
      // el reloj de la escena conserva "paused" al reiniciarla: hay que soltarlo antes de salir
      this.time.paused = false;
      Transitions.go(this, 'Training', { mode: this.mode, table: this.table, tables: this.tables });
    });
    panel.popIn();
    this.summaryRoot = root;
  }

  closeTrainingSummary() {
    if (!this.summaryRoot) return;
    this.summaryRoot.destroy();
    this.summaryRoot = null;
    this.paused = false;
    this.time.paused = false;
    this.matter.world.resume();
  }

  // ---------------------------------------------------------------------------
  // [MODO ENTRENAMIENTO] Potenciadores del inventario (save.inventory = {hint, extraBird, ...})
  //  - extraBird: +1 pájaro rojo al empezar un nivel de campaña (se gasta automáticamente)
  //  - hint: botón "Pista" junto a la pregunta; quita 2 respuestas incorrectas (se gasta al usarlo)
  // ---------------------------------------------------------------------------
  /** Gasta una unidad de un potenciador. Devuelve true si había. */
  consumePowerup(id) {
    return Cuenta.gasta(id); // [web] son de la cuenta
  }

  useExtraBirdPowerup() {
    this.usedExtraBird = false;
    if (this.mode !== 'campaign' || !this.consumePowerup('extraBird')) return;
    this.usedExtraBird = true;
    this.birdQueue.push('red');
    this.time.delayedCall(700, () => Toast.show(this, '¡Pájaro extra!', { color: COLORS.primary, icon: 'icon_heart', duration: 1500 }));
  }

  addHintButton() {
    const inv = SaveManager.get().inventory;
    const n = inv && inv.hint > 0 ? inv.hint : 0;
    const qp = this.questionPanel;
    if (!n || !qp.root || typeof qp.eliminateWrong !== 'function') return;
    const q = this.currentQ;
    const btn = new Button(this, 205, GAME_H / 2 + 20, {
      text: `Pista ×${n}`,
      width: 250,
      height: 96,
      color: 'gold',
      icon: 'icon_bolt',
      iconSize: 52,
      fontSize: 32,
      onClick: () => {
        if (qp.locked || this.currentQ !== q || this.paused) return;
        if (!this.consumePowerup('hint')) return;
        qp.eliminateWrong(2);
        Toast.show(this, '¡Pista! Quedan 2 respuestas', { color: COLORS.gold, icon: 'icon_bolt', duration: 1200 });
        btn.disableInteractive();
        this.tweens.add({ targets: btn, alpha: 0, scale: 0.6, duration: 250, onComplete: () => btn.destroy() });
      },
    });
    btn.setScrollFactor(0);
    qp.root.add(btn);
    this.hintBtn = btn;
    btn.setScale(0);
    this.tweens.add({ targets: btn, scale: 1, duration: 300, delay: 450, ease: 'Back.easeOut' });
  }
  // [/MODO ENTRENAMIENTO]

  // ---------------------------------------------------------------------------
  // API para pruebas automáticas (window.__MB)
  // ---------------------------------------------------------------------------
  testState() {
    const q = this.currentQ;
    return {
      scene: 'Game',
      gameState: this.paused ? 'PAUSED' : this.state,
      birdsLeft: this.waitingBirds.length + (this.slingshot.bird || this.hoppingBird ? 1 : 0),
      enemiesLeft: this.enemies.length,
      score: this.score,
      question: q && (this.state === STATES.QUESTION || this.state === STATES.EXPLAIN) ? { a: q.a, b: q.b, answer: q.answer, options: q.options.slice() } : null,
      // EXPANSIÓN 2.0 (extra, solo QA)
      mode: this.mode,
      levelId: this.level.id,
      boss: this.boss ? { type: this.boss.bossType || 'v1', hp: Math.max(0, this.boss.hp), maxHp: this.boss.maxHp, phase: this.boss.phase ?? 0, dead: this.boss.dead, shield: this.boss.shieldUp ? this.boss.shieldUp() : false } : null,
      gravity: { ...this.gravity },
      wind: (this.wind && this.wind.x) || 0,
      levelCoins: this.levelCoins,
      // 3.0
      secretId: this.secretId || null,
      shots: this.shotsFired || 0,
      eventSeed: this.eventSeed ?? null,
      // 4.0
      ascended: !!this.ascended,
      run: this.run,
      kills: this.kills || 0,
      enemies: this.enemies.map((e) => ({ type: e.type, variant: e.variant || 'normal', hp: Math.round(e.hp), maxHp: e.maxHp, x: Math.round(e.x), y: Math.round(e.y) })),
    };
  }

  /** Cierra la explicación (si la hay) para que haya una pregunta activa */
  ensureQuestion() {
    if (this.state === STATES.INTRO) this.endIntro();
    if (this.explanation) {
      const ex = this.explanation;
      this.explanation = null;
      ex.onDone = null;
      ex.destroyNow();
      this.askQuestion({ table: this.currentQ ? this.currentQ.table : undefined, retry: true });
    }
    return this.state === STATES.QUESTION && this.questionPanel.visible && !this.questionPanel.locked;
  }

  testAnswer(correct) {
    if (!this.ensureQuestion()) return false;
    const q = this.currentQ;
    const value = correct ? q.answer : q.options.find((o) => o !== q.answer);
    this.questionPanel.choose(value, null);
    return true;
  }

  testLaunch(angleDeg = 45, power = 1) {
    if (this.state !== STATES.AIM || !this.slingshot.bird) return false;
    return this.slingshot.fireAt(angleDeg, power);
  }

  testKillAll() {
    [...this.enemies].forEach((e) => this.destruction.killEnemy(e));
    return true;
  }

  testSkipToEnd() {
    this.testKillAll();
    this.questionPanel.destroyNow();
    if (this.explanation) {
      this.explanation.destroyNow();
      this.explanation = null;
    }
    if (this.state !== STATES.WIN) {
      this.state = STATES.RESOLVE;
      this.win();
    }
    return true;
  }
}
