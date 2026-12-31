// Punto de entrada: configuración de Phaser (Matter), registro de escenas y ganchos de test.
import { GAME_W, GAME_H, PHYS, SCENES } from './config/constants.js';
import SaveManager from './core/SaveManager.js';
import AudioManager from './core/AudioManager.js';
import EventBus from './core/EventBus.js';
import { BIRDS } from './data/birds.js';
import { LEVELS_BY_WORLD } from './data/levels/index.js';

import AssetLoader from './core/AssetLoader.js';
import BootScene from './scenes/BootScene.js';
import PreloadScene from './scenes/PreloadScene.js';
import MenuScene from './scenes/MenuScene.js';
import WorldMapScene from './scenes/WorldMapScene.js';
import LevelSelectScene from './scenes/LevelSelectScene.js';
import GameScene from './scenes/GameScene.js';
import VictoryScene from './scenes/VictoryScene.js';
import DefeatScene from './scenes/DefeatScene.js';
import CollectionScene from './scenes/CollectionScene.js';
import ShopScene from './scenes/ShopScene.js';
import AchievementsScene from './scenes/AchievementsScene.js';
import StatsScene from './scenes/StatsScene.js';
import SettingsScene from './scenes/SettingsScene.js';
import TrainingScene from './scenes/TrainingScene.js';
// EXPANSIÓN 2.0
import ChallengesScene from './scenes/ChallengesScene.js';
// 3.0
import DiscoveryScene from './scenes/DiscoveryScene.js';
import SecretLevels from './progression/SecretLevels.js';
import EventsSystem from './systems/EventsSystem.js';
import PickupsSystem from './systems/PickupsSystem.js';
import { SECRET_LEVELS } from './data/levels/secret/index.js';
import { EVENTS } from './systems/events/index.js';
import { ENCOUNTERS } from './data/encounters.js';
import { PICKUP_TYPES } from './data/pickups.js';
import ScenerySystem from './systems/ScenerySystem.js'; // 3.0 scenery (QA: __MB.setScenery)
import { SCENARIO_IDS } from './data/scenery.js';
import { registerAudio } from './audio/index.js';
import CosmeticsSystem from './systems/CosmeticsSystem.js';
import { COSMETICS } from './data/cosmetics.js';
import { BOSS_IDS } from './entities/bosses/index.js';
// 4.0 (docs/V4_SPEC.md)
import AlbumScene from './scenes/AlbumScene.js';
import WardrobeScene from './scenes/WardrobeScene.js';
import ProfileScene from './scenes/ProfileScene.js';
import EndgameHubScene from './scenes/EndgameHubScene.js';
import TowerScene from './scenes/TowerScene.js';
import SurvivalScene from './scenes/SurvivalScene.js';
import ChestOpenScene from './scenes/ChestOpenScene.js';
import LegendaryChallengesScene from './scenes/LegendaryChallengesScene.js';
import Modes from './core/Modes.js';
import Endgame from './progression/Endgame.js';
import Profile from './progression/Profile.js';
import Album from './progression/Album.js';
import Chests from './progression/Chests.js';
import Tower from './progression/Tower.js';
import Survival from './progression/Survival.js';
import { VARIANT_IDS } from './data/variants.js';
import { ENDGAME_WORLD_IDS } from './data/worlds.js';
import { getAscendedLevel, ascendedIndices, findLevel } from './data/levels/index.js';
import { getRank } from './data/profile.js';
// ---- 4.0: ESCENAS EXTRA por agente. Añade tu import en TU línea-ancla (sin tocar las demás) y la escena en el
// bloque de SCENE_LIST con tu misma ancla. No reformatees el archivo.
// [v4:cosmetics]
// [v4:elites]
// [v4:chests-shop]
// [v4:bosses]
// [v4:profile-ranks]
// [v4:endgame-hub]
import EndgameCinemaScene from './scenes/EndgameCinemaScene.js';
// [v4:tower-survival]
// [v4:album]
import AlbumRevealScene from './scenes/AlbumRevealScene.js';
// [v4:menu]
// [v4:world9] [v4:world10] [v4:world11] [v4:world12]
// escena global de avisos (logros, subidas de nivel…): SIEMPRE la última para dibujarse encima
import OverlayScene from './scenes/OverlayScene.js';

// Lista de escenas (el orden importa: la primera arranca automáticamente)
export const SCENE_LIST = [
  BootScene,
  PreloadScene,
  MenuScene,
  WorldMapScene,
  LevelSelectScene,
  GameScene,
  VictoryScene,
  DefeatScene,
  CollectionScene,
  ShopScene,
  AchievementsScene,
  StatsScene,
  SettingsScene,
  TrainingScene,
  ChallengesScene,
  DiscoveryScene, // 3.0
  // 4.0
  AlbumScene,
  WardrobeScene,
  ProfileScene,
  EndgameHubScene,
  TowerScene,
  SurvivalScene,
  ChestOpenScene,
  LegendaryChallengesScene,
  // ---- 4.0: escenas extra por agente (una por línea, debajo de tu ancla; OverlayScene SIEMPRE la última)
  // [v4:cosmetics]
  // [v4:chests-shop]
  // [v4:bosses]
  // [v4:profile-ranks]
  // [v4:endgame-hub]
  EndgameCinemaScene,
  // [v4:tower-survival]
  // [v4:album]
  AlbumRevealScene,
  // [v4:menu]
  OverlayScene,
];

// AUDITORÍA 4.0: texturas de combate bajo demanda (core/AssetLoader.js). Cada escena, en su preload(), pide o suelta
// las que le tocan; se engancha aquí para no repetirlo en las 30 escenas (GameScene pide las suyas ella misma).
for (const Cls of SCENE_LIST) {
  if (typeof Cls !== 'function' || Cls === GameScene || Cls === BootScene || Cls === PreloadScene) continue;
  const own = Cls.prototype.preload;
  Cls.prototype.preload = function preloadWithSprites() {
    if (own) own.call(this);
    try {
      AssetLoader.sceneSprites(this);
    } catch (e) {
      console.warn('[main] texturas de combate', e);
    }
  };
}

SaveManager.load();
registerAudio(AudioManager); // efectos y temas de audio/*.js (EXPANSIÓN 2.0)

const config = {
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_W,
  height: GAME_H,
  backgroundColor: '#4FC3F7',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  input: {
    activePointers: 3,
  },
  // Todo el audio lo genera AudioManager (WebAudio); el sistema de sonido de Phaser no se usa.
  audio: { noAudio: true },
  render: { antialias: true, powerPreference: 'high-performance' },
  physics: {
    default: 'matter',
    matter: {
      gravity: { y: PHYS.gravityY },
      debug: false,
      enableSleeping: true,
      positionIterations: 10,
      velocityIterations: 8,
      // El paso de física lo controla GameScene con un acumulador de paso fijo (tiempo real
      // independiente de los FPS de la pantalla: 30, 60 o 120 Hz se comportan igual).
      autoUpdate: false,
      runner: { isFixed: true, fps: 60 },
    },
  },
  scene: SCENE_LIST,
};

const game = new Phaser.Game(config);

// 3.0: motor de niveles secretos (oyentes del EventBus + pantalla de descubrimiento automática)
if (game.isBooted && game.scene.getScene('WorldMap')) SecretLevels.init(game);
else game.events.once('ready', () => SecretLevels.init(game));

// 4.0: núcleos del endgame, el perfil y el álbum (oyentes del EventBus; idempotentes)
const initV4 = () => {
  Album.init(game);
  Profile.init(game);
  Endgame.init(game);
};
if (game.isBooted) initV4();
else game.events.once('ready', initV4);

// Reanudar el AudioContext en el primer gesto del usuario (requisito de los navegadores)
const unlockAudio = () => AudioManager.unlock();
['pointerdown', 'touchstart', 'keydown'].forEach((ev) => window.addEventListener(ev, unlockAudio, { passive: true }));

// Evitar gestos del navegador (zoom con dos dedos, menú contextual) sobre el juego
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------------------------------------------------------------------------
// Ganchos de test (QA automatizada). No afectan al juego normal.
// ---------------------------------------------------------------------------
// escenas activas "de verdad" (la capa global de avisos 'Overlay' no cuenta)
function mainScenes() {
  return game.scene.getScenes(true).filter((s) => s.scene.key !== 'Overlay');
}

function activeKey() {
  const active = mainScenes();
  return active.length ? active[active.length - 1].scene.key : null;
}

function gameScene() {
  const s = game.scene.getScene(SCENES.GAME);
  return s && s.sys.isActive() ? s : null;
}

window.__MB = {
  game,
  EventBus,
  SaveManager,
  scene: (key) => game.scene.getScene(key),
  state() {
    const g = gameScene();
    if (g && g.testState) return g.testState();
    return { scene: activeKey(), gameState: null, birdsLeft: 0, enemiesLeft: 0, score: 0, question: null };
  },
  answerCorrect: () => !!(gameScene() && gameScene().testAnswer(true)),
  answerWrong: () => !!(gameScene() && gameScene().testAnswer(false)),
  launch: (angleDeg = 45, power0to1 = 1) => !!(gameScene() && gameScene().testLaunch(angleDeg, power0to1)),
  skipToEnd: () => !!(gameScene() && gameScene().testSkipToEnd()),
  killAll: () => !!(gameScene() && gameScene().testKillAll()),
  unlockAll() {
    SaveManager.update((s) => {
      s.birds.unlocked = BIRDS.map((b) => b.id);
      // (solo la campaña 1: los mundos 9-12 se abren con __MB.unlockEndgame)
      for (const [w, list] of Object.entries(LEVELS_BY_WORLD)) {
        if (Number(w) > 8) continue;
        for (const lv of list) {
          const prev = s.progress.levels[lv.id] || { stars: 0, best: 0 };
          s.progress.levels[lv.id] = { stars: Math.max(1, prev.stars || 0), best: prev.best || 0, done: true };
        }
      }
      s.progress.unlockAll = true;
    });
    BIRDS.forEach((b) => EventBus.emit('bird:unlocked', { id: b.id }));
    return true;
  },
  resetSave() {
    SaveManager.reset();
    EventBus.emit('settings:changed', SaveManager.getSettings());
    return true;
  },
  /** Navegación directa (no forma parte del contrato, útil para QA) */
  goto(key, data = {}) {
    const cur = mainScenes()[0];
    // INTEGRACIÓN 3.0: navegación DIRECTA de QA. Tras una Victoria con secretos pendientes, scene.start pasa
    // antes por la pantalla de descubrimiento (SecretLevels.afterGame); aquí se usa el start original.
    if (cur) Phaser.Scenes.ScenePlugin.prototype.start.call(cur.scene, key, data);
    return true;
  },

  // ---------------------------------------------------------------------------
  // EXPANSIÓN 2.0 (solo QA)
  // ---------------------------------------------------------------------------
  /** Abre un nivel de campaña (world 1-based, index 0-based). opts: {bossType} fuerza el jefe ('v1' = original) */
  gotoLevel(world, index = 0, opts = {}) {
    const data = { worldId: Number(world), levelIndex: Number(index), mode: opts.mode || 'campaign' };
    if (opts.bossType || this._bossOverride) data.bossOverride = opts.bossType || this._bossOverride;
    if (opts.challengeId) data.challengeId = opts.challengeId;
    return this.goto('Game', data);
  },
  /** Fuerza el tipo de jefe para los próximos gotoLevel (null = sin forzar) */
  setBoss(bossType) {
    this._bossOverride = bossType || null;
    return BOSS_IDS.includes(bossType) || bossType === 'v1' || !bossType;
  },
  bossIds: () => BOSS_IDS.slice(),
  /** Equipa un cosmético: slot 'hat'|'glasses'|'face'|'neck'|'back'|'skin'|'trail'|'impact'|'aura' ('accessory' = alias 3.0; itemId null = quitar) */
  equip: (birdId, slot, itemId) => CosmeticsSystem.equip(birdId, slot, itemId),
  /** Todo para probar: pájaros, cosméticos, monedas y gemas */
  giveAll() {
    this.unlockAll();
    CosmeticsSystem.giveAll();
    SaveManager.update((s) => {
      s.player.coins = Math.max(s.player.coins, 99999);
      s.player.gems = Math.max(s.player.gems || 0, 9999);
    });
    EventBus.emit('coins:changed', { coins: SaveManager.get().player.coins, delta: 0 });
    Album.backfill(); // 4.0: lo regalado por QA también queda fechado en el álbum
    return { birds: BIRDS.length, cosmetics: COSMETICS.length };
  },
  /** Crea un enemigo en la partida actual: spawnEnemy('basic', 1500, 700, {behavior:'…'}) */
  spawnEnemy(type, x, y, extra = {}) {
    const g = gameScene();
    if (!g) return false;
    g.api.spawnEnemy({ type, x, y, ...extra }, { anim: extra.anim || 'pop' });
    return true;
  },
  /** Crea una mecánica en caliente: addMechanic({type:'lowGravity', y:0.5}) */
  addMechanic(entry) {
    const g = gameScene();
    const ms = g && g.systems.get('MechanicsSystem');
    return !!(ms && ms.spawn(entry));
  },
  /** Acceso a la API de la partida (scene.api) */
  api: () => (gameScene() ? gameScene().api : null),

  // ---------------------------------------------------------------------------
  // ACTUALIZACIÓN 3.0 (solo QA) — docs/V3_SPEC.md §13
  // ---------------------------------------------------------------------------
  SecretLevels,
  /** Descubre un nivel secreto ('1-S1'). Devuelve true si era nuevo. */
  discoverSecret: (id) => SecretLevels.discover(id),
  /** Estado de los secretos: {total, discovered, completed, stars, pending, levels:[{id, progress}], stats} */
  secretState: () => SecretLevels.state(),
  /** Vuelve a evaluar las condiciones → ids recién descubiertos */
  checkSecrets: () => SecretLevels.check(),
  secretIds: () => SECRET_LEVELS.map((l) => l.id),
  /** Abre un nivel secreto (aunque no esté descubierto) */
  gotoSecret(id, opts = {}) {
    if (!SECRET_LEVELS.some((l) => l.id === id)) return false;
    return this.goto('Game', { secretId: id, ...opts });
  },
  /** Semilla de eventos/encuentros de las próximas partidas (null = aleatoria) */
  setEventSeed: (n) => EventsSystem.setSeed(n),
  eventTypes: () => Object.keys(EVENTS),
  encounterIds: () => Object.keys(ENCOUNTERS),
  pickupTypes: () => Object.keys(PICKUP_TYPES),
  /** Lanza un evento en la partida actual: forceEvent('storm', {wind: 0.3}, {telegraph: false}) */
  forceEvent(type, cfg = {}, opts = {}) {
    const g = gameScene();
    const es = g && g.systems.get('EventsSystem');
    return !!(es && es.force(type, cfg, opts));
  },
  /** Lanza un encuentro especial: forceEncounter('golden', {pos: {x: 1500}, telegraph: false}) */
  forceEncounter(id, opts = {}) {
    const g = gameScene();
    const es = g && g.systems.get('EncountersSystem');
    return !!(es && es.force(id, opts));
  },
  /**
   * Da un objeto: givePickup('key') lo añade al guardado; givePickup('1-S1:llave') recoge ESE objeto del
   * nivel en curso (como si lo tocara un pájaro). Devuelve {id, type, isNew} | true | null.
   */
  givePickup(typeOrId, opts = {}) {
    const g = gameScene();
    const ps = g && g.systems.get('PickupsSystem');
    if (ps && ps.items.some((it) => it.id === typeOrId)) return ps.collect(typeOrId);
    return PickupsSystem.give(typeOrId, opts);
  },
  // ---- 3.0 escenarios (agente scenery): visor de QA
  /** Cambia de escenario: en partida, en caliente con fundido; además lo fuerza en las siguientes (null = normal) */
  setScenery(id) {
    const g = gameScene();
    const sn = g && g.systems.get('ScenerySystem');
    const ok = ScenerySystem.force(id || null);
    if (id && !ok) return false;
    return id && sn ? sn.setScenery(id) : true;
  },
  sceneryIds: () => SCENARIO_IDS.slice(),
  /** 'auto' (por defecto: baja sola si va a menos de 30 fps), 'high' o 'low' → {quality, lowPower} */
  sceneryQuality: (q) => ScenerySystem.setQuality(q),
  /** {id, bg, ground, layers, ambients, glows, objects, particles, sceneObjects, fps} de la partida en curso */
  sceneryStats() {
    const g = gameScene();
    const sn = g && g.systems.get('ScenerySystem');
    return sn ? sn.stats() : null;
  },
  // ---------------------------------------------------------------------------
  // 4.0 ULTIMATE (solo QA) — docs/V4_SPEC.md §11
  // ---------------------------------------------------------------------------
  Modes,
  Endgame,
  Profile,
  Album,
  Chests,
  Tower,
  Survival,
  /**
   * Abre el endgame. opts.all = true abre además los cuatro mundos, todos sus niveles, las versiones ascendidas y
   * las guaridas (bandera save.endgame.unlockAll). opts.complete = [9, 10] marca esos mundos como completados.
   */
  unlockEndgame(opts = {}) {
    Endgame.unlock({ silent: true, source: 'qa' });
    SaveManager.update((s) => {
      if (opts.all) s.endgame.unlockAll = true;
      for (const w of opts.complete || []) {
        for (const lv of LEVELS_BY_WORLD[w] || []) {
          const prev = s.progress.levels[lv.id] || { stars: 0, best: 0 };
          s.progress.levels[lv.id] = { stars: Math.max(1, prev.stars || 0), best: prev.best || 0, done: true };
        }
      }
    });
    return Endgame.state();
  },
  /** Abre un mundo en la selección de nivel (1-12) */
  gotoWorld(world) {
    return this.goto('LevelSelect', { worldId: Number(world) });
  },
  /** Abre la versión ascendida de un nivel: gotoAscended(9, 0) o gotoAscended('9-1'). false si ese nivel no la tiene. */
  gotoAscended(world, index = 0) {
    let w = Number(world);
    let i = Number(index);
    if (typeof world === 'string' && world.includes('-')) {
      const f = findLevel(world);
      if (!f) return false;
      [w, i] = [f.worldId, f.levelIndex];
    }
    if (!getAscendedLevel(w, i)) return false;
    return this.goto('Game', { worldId: w, levelIndex: i, ascended: true });
  },
  ascendedIndices: (world) => ascendedIndices(world),
  endgameWorlds: () => ENDGAME_WORLD_IDS.slice(),
  /** Abre la guarida de un jefe adicional: gotoLair('kraken', {variant: 'legendary'}) */
  gotoLair(bossId, opts = {}) {
    return this.goto('Game', { mode: 'lair', run: { bossId, variant: opts.variant || null } });
  },
  /** Da cofres: giveChest('gold', 2) → inventario */
  giveChest(tier = 'wood', n = 1) {
    Chests.grant(tier, 'qa', n);
    return Chests.inventory();
  },
  /** Abre un cofre (aplica y guarda el botín): openChest('gold') → {tier, rewards, coins, gems, cosmetics, pity} | null */
  openChest: (tier, opts = {}) => Chests.open(tier, opts),
  /** Suma experiencia → {level, xp, ups} */
  addXp(n = 100) {
    const ups = Profile.addXp(n, 'qa');
    const s = Profile.summary();
    return { level: s.level, xp: s.xp, ups };
  },
  /** Fija el rango de endgame ('bronze' … 'supreme'; '' = sin rango) */
  setRank: (id) => Profile.setRank(id) && (getRank(id) ? id : ''),
  /** Crea un enemigo con variante en la partida actual: spawnVariant('helmet', 'legendary', 1500, 700, {mods: ['berserker']}) */
  spawnVariant(type, variant = 'elite', x = 1500, y = 700, extra = {}) {
    if (!VARIANT_IDS.includes(variant)) return false;
    return this.spawnEnemy(type, x, y, { ...extra, variant });
  },
  variantIds: () => VARIANT_IDS.slice(),
  /** Empieza la Torre del Caos en un piso (por defecto el 1): startTower(10) */
  startTower(floor = 1, seed = 12345) {
    const cur = mainScenes()[0];
    if (!cur) return false;
    Tower.start(cur, { floor, seed, resume: false });
    return true;
  },
  /** Empieza la Supervivencia en una oleada: startSurvival(5) */
  startSurvival(wave = 1, seed = 12345) {
    const cur = mainScenes()[0];
    if (!cur) return false;
    Survival.start(cur, { wave, seed });
    return true;
  },
  /** Estado del álbum: {counts, kills, totalKills, bossWins, claimed, math, migratedAt} */
  album: () => Album.state(),
  /** Estado del perfil: {summary, stats, save, ranks} */
  profile: () => Profile.state(),
  /** Estado del endgame: {unlocked, worlds, lairs, tower, survival, legendary, rank, ascendedSave} */
  endgame: () => Endgame.state(),

  /** save.exploration + resumen de la partida en curso (objetos, estructuras, eventos, encuentros…) */
  exploration() {
    const g = gameScene();
    const out = { save: JSON.parse(JSON.stringify(SaveManager.get().exploration)), secretLevels: JSON.parse(JSON.stringify(SaveManager.get().secretLevels)), level: null };
    if (g) {
      const S = (n) => g.systems.get(n);
      const ex = S('ExplorationSystem');
      const pk = S('PickupsSystem');
      const ev = S('EventsSystem');
      const en = S('EncountersSystem');
      const mc = S('MechanismsSystem');
      const sn = S('ScenerySystem');
      out.level = {
        id: g.level.id,
        tags: ex ? JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(ex.tags).map(([k, v]) => [k, { alive: v.alive, done: v.done, declared: !!v.declared }])))) : {},
        entrances: ex ? ex.entrances.map((e) => ({ id: e.id, hidden: e.hidden, found: e.found, used: e.used })) : [],
        pickups: pk ? pk.items.map((it) => ({ id: it.id, type: it.type, state: it.state, progress: it.progress, need: it.need, x: it.x, y: it.y })) : [],
        events: ev ? { seed: ev.seed, planned: ev.planned.map((p) => ({ type: p.type, when: p.when, random: !!p.random, fired: p.fired })), active: ev.active.map((i) => ({ type: i.eventType, started: i.started })), history: ev.history.slice() } : null,
        encounters: en ? { planned: en.planned.map((p) => ({ id: p.id, when: p.when, random: !!p.random, fired: p.fired })), live: en.live.map((x) => ({ id: x.id, done: x.done, alive: !!(x.enemy && !x.enemy.dead), turns: x.turns })) } : null,
        mechanisms: mc ? mc.entries.map((e) => ({ id: e.id, done: e.done, count: e.count })) : [],
        scenery: sn ? { layers: sn.layers.length, ambients: sn.ambients.map((a) => a.type), light: !!sn.light } : null,
      };
    }
    return out;
  },
};

// 4.0: ganchos de QA de otros módulos SIN editar este archivo. En tu módulo (nivel superior):
//   EventBus.on('qa:ready', (MB) => Object.assign(MB, { miGancho() {…} }));
EventBus.emit('qa:ready', window.__MB);
