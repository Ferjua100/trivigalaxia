// Punto de entrada del sistema de recompensas. initProgression(game) (idempotente) conecta
// los oyentes del EventBus que emite GameScene y registra la escena global 'Overlay'
// (avisos de logros, subidas de nivel, misiones… por encima de todas las escenas).
//
// Eventos que se escuchan: answer, enemy:killed, block:destroyed, level:complete, boss:defeated,
// level:fail, coins:changed, bird:unlocked, settings:changed (+ propios para revisar logros).
// Nada de esto modifica GameScene: solo se lee su estado (modo, id del nivel) cuando hace falta.

import SaveManager from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import { WORLDS } from '../data/worlds.js';
import { getLevelCount, getFinalLevelIndex } from '../data/levels/index.js';
import { isWorldComplete } from '../ui/MapProgress.js';
import Progression, { XP, ensureSchema, bumpCounter, persistSoon } from './Progression.js';
import Achievements from './Achievements.js';
import DailyMissions from './DailyMissions.js';
import Chests from './Chests.js';
import OverlayScene, { Overlay } from '../scenes/OverlayScene.js';
import { RANKS } from '../data/profile.js';
import { LEGENDARY_CHALLENGES, legendaryState } from '../data/legendary.js';
import { ENDGAME_WORLD_IDS } from '../data/worlds.js';

// ---------------------------------------------------------------------------
// 4.0 — FUENTES DE COFRES (agente chests-shop; tabla completa en docs/ECONOMY.md). Todo se gana JUGANDO.
// Los cofres de «una sola vez» usan Chests.grantOnce(clave…): repetir el evento (o que otro módulo vuelva a
// avisar) nunca da el cofre dos veces.
// ---------------------------------------------------------------------------
export const CHEST_SOURCES = {
  /** tres estrellas por primera vez: campaña 1 / mundos legendarios */
  stars: 'wood',
  stars2: 'silver',
  /** niveles NUEVOS superados: cada `every` → cofre */
  levels: { every: 5, tier: 'wood' },
  levels2: { every: 3, tier: 'silver' },
  /** jefes (primera vez): intermedio / final de mundo 1-8 / final de mundo legendario */
  bossMid: 'wood',
  boss: 'gold',
  boss2: 'epic',
  /** mundos completados */
  world: 'gold',
  world2: 'legend',
  /** ascendido */
  ascendedLevel: 'silver',
  ascendedStars: 'gold',
  ascendedWorld: 'legend',
  /** guaridas */
  lair: 'epic',
  lairLegend: 'legend',
  /** subir de nivel: cada 3 madera y cada 6 oro (Progression.levelUpReward) + cada 10 épico */
  levelup10: 'epic',
  /** rangos de endgame */
  rank: { bronze: 'silver', silver: 'silver', gold: 'gold', platinum: 'gold', diamond: 'epic', master: 'epic', legend: 'legend', supreme: 'legend' },
  /** medallas de los Desafíos (1 bronce, 2 plata, 3 oro) */
  challenge: { 1: 'wood', 2: 'silver', 3: 'gold' },
  /** desafíos legendarios y colecciones */
  legendary: 'epic',
  collection: 'gold',
};

let initialized = false;
let gameRef = null;
let lastGameCoinsDelta = 0; // monedas que GameScene acaba de dar por el nivel (para "Monedas x2")
let lastLevelId = null;
let pendingReport = null;
let checkTimer = null;

/** Revisa los logros en el siguiente ciclo (agrupa ráfagas de eventos) */
function scheduleCheck() {
  if (checkTimer) return;
  checkTimer = setTimeout(() => {
    checkTimer = null;
    Achievements.check();
  }, 0);
}

function missionSnapshot() {
  return DailyMissions.getList().map((m) => ({ id: m.id, progress: m.progress }));
}

function startSession() {
  Progression.resetSession();
  Progression.session.missionsStart = missionSnapshot();
  ensureSchema().progression.levelWrong = 0;
}

function gameScene() {
  return gameRef ? gameRef.scene.getScene('Game') : null;
}

// ---------------------------------------------------------------------------
// Oyentes
// ---------------------------------------------------------------------------
function onAnswer({ a, b, correct, ms, table, shielded } = {}) {
  const s = ensureSchema();
  const pr = s.progression;
  if (correct) {
    bumpCounter('correct');
    pr.streak += 1;
    const c = s.achievements.counters;
    c.bestStreak = Math.max(c.bestStreak || 0, pr.streak);
    const fast = Number(ms) > 0 && ms < 3000;
    if (fast) bumpCounter('fast');
    DailyMissions.track('answers', 1);
    DailyMissions.track('table', 1, { tables: [a, b, table] });
    if (fast) DailyMissions.track('fast', 1);
    DailyMissions.track('streak', pr.streak);
    Progression.addXP(XP.correct + (fast ? XP.fast : 0), 'answer');
  } else {
    // shielded:true (potenciador "Escudo de racha" gastado por GameScene) → la racha no se rompe
    if (!shielded) pr.streak = 0;
    pr.levelWrong += 1;
  }
  persistSoon();
  scheduleCheck();
}

function onEnemyKilled({ type } = {}) {
  bumpCounter('kills');
  DailyMissions.track('kills', 1);
  if (type !== 'boss') Progression.addXP(XP.kill, 'kill');
  persistSoon();
  scheduleCheck();
}

function onBlockDestroyed() {
  bumpCounter('blocks');
  DailyMissions.track('blocks', 1);
  persistSoon();
  scheduleCheck();
}

function onCoinsChanged(ev = {}) {
  // solo las monedas que da GameScene (las nuestras llevan source:'progression')
  if (ev.source !== 'progression' && Number(ev.delta) > 0) lastGameCoinsDelta = ev.delta;
}

function onLevelComplete({ worldId, levelIndex, stars = 0, firstClear = false } = {}) {
  const s = ensureSchema();
  const pr = s.progression;
  const gs = gameScene();
  const mode = (gs && gs.mode) || 'campaign';
  const levelId = (gs && gs.level && gs.level.id) || `${worldId}-${levelIndex + 1}`;
  lastLevelId = levelId;
  Progression.quiet = true; // los avisos de este momento los enseña la escena Victoria

  Progression.addXP(XP.levelComplete, 'level');
  const prevBest = pr.bestStars[levelId] || 0;
  if (mode === 'campaign') {
    const newStars = Math.max(0, stars - prevBest);
    if (newStars) Progression.addXP(newStars * XP.newStar, 'stars');
    pr.bestStars[levelId] = Math.max(prevBest, stars);
    const campaign2 = ENDGAME_WORLD_IDS.includes(Number(worldId));
    // primera vez con 3 estrellas → cofre de madera (de plata en los mundos legendarios)
    if (stars >= 3 && prevBest < 3) Progression.grantChest(campaign2 ? CHEST_SOURCES.stars2 : CHEST_SOURCES.stars, campaign2 ? 'stars2' : 'stars');
    // 4.0: niveles NUEVOS superados → cada 5 un cofre de madera (cada 3 uno de plata en los mundos legendarios)
    if (firstClear) {
      const key = campaign2 ? 'levels2' : 'levels';
      const rule = CHEST_SOURCES[key];
      const src = s.chests.sources && typeof s.chests.sources === 'object' ? s.chests.sources : (s.chests.sources = {});
      src[key] = (Number(src[key]) || 0) + 1;
      if (src[key] % rule.every === 0) Progression.grantChest(rule.tier, key);
    }
  }
  DailyMissions.track('stars', stars);
  DailyMissions.track('levels', 1);
  if (stars >= 3) DailyMissions.track('threeStars', 1);
  if (pr.levelWrong === 0) pr.perfectLevels += 1;

  // potenciador "Monedas x2"
  if (lastGameCoinsDelta > 0 && Progression.consumeItem('doubleCoins')) {
    Progression.session.bonusCoins += lastGameCoinsDelta;
    Progression.addCoins(lastGameCoinsDelta, 'doubleCoins');
  }
  lastGameCoinsDelta = 0;

  // mundos completados (su jefe final superado)
  if (mode === 'campaign') {
    for (const w of WORLDS) {
      if (!pr.worldsDone.includes(w.id) && isWorldComplete(w.id)) {
        pr.worldsDone.push(w.id);
        Progression.addXP(XP.world, 'world');
        Progression.addGems(10, 'world');
        Progression.grantChest('gold', 'world');
        Progression.session.worldsDone = (Progression.session.worldsDone || []).concat(w.id);
      }
    }
    Progression.checkWorldBirds();
  }
  SaveManager.save();

  pendingReport = { levelId, mode, stars, worldId, levelIndex };
  // boss:defeated llega justo después (en la misma pila): el informe se cierra en el siguiente microtick
  Promise.resolve().then(finishLevelReport);
}

function onBossDefeated({ worldId, mode } = {}) {
  const pr = ensureSchema().progression;
  bumpCounter('bosses');
  Progression.addXP(XP.boss, 'boss');
  const id = lastLevelId || `boss-${worldId}`;
  if (!pr.bossesBeaten.includes(id)) {
    pr.bossesBeaten.push(id);
    Progression.addGems(3, 'boss');
    // 4.0: las guaridas, la Torre y la Supervivencia entregan sus propios cofres (endgame:lairWin, Tower.js, Survival.js)
    if (mode !== 'lair' && mode !== 'tower' && mode !== 'survival') {
      // jefe final del mundo (último nivel) → cofre de oro (ÉPICO en los mundos legendarios); jefe intermedio → de madera
      const idx = Number(String(id).split('-')[1]) - 1;
      const isFinal = Number.isFinite(idx) && idx === getFinalLevelIndex(worldId);
      const campaign2 = ENDGAME_WORLD_IDS.includes(Number(worldId)) && (!mode || mode === 'campaign');
      if (isFinal) Progression.grantChest(campaign2 ? CHEST_SOURCES.boss2 : CHEST_SOURCES.boss, campaign2 ? 'boss2' : 'boss');
      else Progression.grantChest(CHEST_SOURCES.bossMid, 'bossMid');
    }
  }
  SaveManager.save();
  scheduleCheck();
}

function finishLevelReport() {
  if (!pendingReport) return;
  Achievements.check();
  const sess = Progression.session;
  const s = ensureSchema();
  const startMap = {};
  (sess.missionsStart || []).forEach((m) => (startMap[m.id] = m.progress));
  const missions = DailyMissions.getList().map((m) => {
    const before = startMap[m.id] ?? 0;
    return { id: m.id, title: m.title, target: m.target, before, after: m.progress, done: m.done, claimed: m.claimed, justDone: m.done && before < m.target };
  });
  Progression.lastReport = {
    ...pendingReport,
    xpGained: sess.xp,
    xpStart: sess.xpStart || { level: s.player.level, xp: s.player.xp },
    xpEnd: { level: s.player.level, xp: s.player.xp },
    levelUps: sess.levelUps.slice(),
    chests: sess.chests.slice(),
    achievements: sess.achievements.slice(),
    birds: sess.birds.slice(),
    worldsDone: (sess.worldsDone || []).slice(),
    bonusCoins: sess.bonusCoins,
    gems: sess.gems,
    missions,
    t: Date.now(),
  };
  pendingReport = null;
  Progression.quiet = false;
  startSession();
}

// ---- 4.0: fuentes de cofres del endgame, rangos, desafíos y colecciones ------------------------------------------
function onEndgameWorld({ worldId } = {}) {
  if (worldId != null) Chests.grantOnce(`world2:${worldId}`, CHEST_SOURCES.world2, 'world2');
}

function onAscendedLevel({ levelId, stars = 0, firstClear } = {}) {
  if (!levelId) return;
  if (firstClear) Chests.grantOnce(`asc:${levelId}`, CHEST_SOURCES.ascendedLevel, 'ascendedLevel');
  if (stars >= 3) Chests.grantOnce(`asc3:${levelId}`, CHEST_SOURCES.ascendedStars, 'ascendedStars');
}

function onAscendedWorld({ worldId } = {}) {
  if (worldId != null) Chests.grantOnce(`ascWorld:${worldId}`, CHEST_SOURCES.ascendedWorld, 'ascendedWorld');
}

function onLairWin({ bossId, variant } = {}) {
  if (!bossId) return;
  Chests.grantOnce(`lair:${bossId}`, CHEST_SOURCES.lair, 'lair');
  if (variant === 'legendary' || variant === 'ascended') Chests.grantOnce(`lairLegend:${bossId}`, CHEST_SOURCES.lairLegend, 'lairLegend');
}

function onPlayerLevelUp({ level } = {}) {
  if (level > 0 && level % 10 === 0) Chests.grantOnce(`levelup10:${level}`, CHEST_SOURCES.levelup10, 'levelup10');
}

/** Rango alcanzado: da el cofre de ese rango y de los anteriores que no se hubieran cobrado */
function onRank({ id } = {}) {
  const i = RANKS.findIndex((r) => r.id === id);
  for (let k = 0; k <= i; k++) {
    const rk = RANKS[k].id;
    const tier = CHEST_SOURCES.rank[rk];
    if (tier) Chests.grantOnce(`rank:${rk}`, tier, k <= 1 ? 'rankLow' : k <= 3 ? 'rankMid' : k <= 5 ? 'rankHigh' : 'rankTop');
  }
}

function onChallengeMedal({ id, medal = 0, prevMedal = 0 } = {}) {
  if (!id) return;
  for (let m = Math.max(1, prevMedal + 1); m <= medal; m++) {
    const tier = CHEST_SOURCES.challenge[m];
    if (tier) Chests.grantOnce(`challenge:${id}:${m}`, tier, ['', 'challengeBronze', 'challengeSilver', 'challengeGold'][m]);
  }
}

function onCollectionClaimed({ id } = {}) {
  if (id) Chests.grantOnce(`collection:${id}`, CHEST_SOURCES.collection, 'collection');
}

/**
 * Repaso por ESTADO del guardado: entrega los cofres de una sola vez que correspondan a lo ya conseguido (rangos,
 * desafíos legendarios superados, mundos legendarios y ascendidos completados, guaridas vencidas). Así no depende de
 * que el módulo dueño avise con un evento concreto, y un guardado que ya lo tenía recibe su cofre al cargar.
 * Devuelve cuántos cofres ha dado.
 */
export function sweepChestSources() {
  const s = SaveManager.get();
  const eg = s.endgame && typeof s.endgame === 'object' ? s.endgame : {};
  const before = Chests.count();
  try {
    const rankId = (eg.rank || {}).id;
    if (rankId) onRank({ id: rankId });
    for (const def of LEGENDARY_CHALLENGES) {
      if (legendaryState(def, s).done) Chests.grantOnce(`legendary:${def.id}`, CHEST_SOURCES.legendary, 'legendary');
    }
    for (const w of ENDGAME_WORLD_IDS) if (isWorldComplete(w)) onEndgameWorld({ worldId: w });
    for (const [bossId, v] of Object.entries(eg.bossLairs || {})) if (v && v.wins > 0) Chests.grantOnce(`lair:${bossId}`, CHEST_SOURCES.lair, 'lair');
  } catch (e) {
    console.warn('[Progression] repaso de cofres', e);
  }
  return Chests.count() - before;
}

function onLevelFail() {
  startSession();
}

function onSettingsChanged() {
  // tras "Borrar progreso" el guardado se ha reiniciado: reconstruir claves y sesión
  ensureSchema();
  DailyMissions.ensureToday();
}

// ---------------------------------------------------------------------------
// API pública
// ---------------------------------------------------------------------------
export function initProgression(game) {
  if (game) gameRef = game;
  if (initialized) return api;
  initialized = true;
  ensureSchema();
  DailyMissions.ensureToday();
  SaveManager.save();

  // escena global de avisos (se registra aquí si main.js no lo ha hecho)
  if (gameRef && !gameRef.scene.getScene('Overlay')) {
    try {
      gameRef.scene.add('Overlay', OverlayScene, false);
    } catch (e) {
      console.warn('[Progression] No se pudo registrar la escena Overlay', e);
    }
  }
  Overlay.setGame(gameRef);

  EventBus.on('answer', onAnswer);
  EventBus.on('enemy:killed', onEnemyKilled);
  EventBus.on('block:destroyed', onBlockDestroyed);
  EventBus.on('coins:changed', onCoinsChanged);
  EventBus.on('level:complete', onLevelComplete);
  EventBus.on('boss:defeated', onBossDefeated);
  EventBus.on('level:fail', onLevelFail);
  EventBus.on('settings:changed', onSettingsChanged);
  ['bird:unlocked', 'shop:purchase', 'mission:claimed', 'chest:opened', 'player:levelup'].forEach((ev) => EventBus.on(ev, scheduleCheck));
  // 4.0: fuentes de cofres (agente chests-shop)
  EventBus.on('endgame:worldComplete', onEndgameWorld);
  EventBus.on('endgame:ascendedLevel', onAscendedLevel);
  EventBus.on('endgame:ascendedComplete', onAscendedWorld);
  EventBus.on('endgame:lairWin', onLairWin);
  EventBus.on('player:levelup', onPlayerLevelUp);
  EventBus.on('profile:rank', onRank);
  EventBus.on('challenge:medal', onChallengeMedal);
  EventBus.on('collection:claimed', onCollectionClaimed);
  EventBus.on('album:claimed', onCollectionClaimed);
  // los desafíos legendarios no tienen evento propio: se repasan por estado tras cada partida y al cargar
  ['level:complete', 'level:fail', 'tower:end', 'survival:end', 'legendary:completed'].forEach((ev) => EventBus.on(ev, () => setTimeout(sweepChestSources, 0)));
  setTimeout(sweepChestSources, 1200);

  startSession();
  // pájaros por mundo y logros ya cumplidos en guardados antiguos (sin avisos durante la carga)
  Progression.quiet = true;
  Progression.checkWorldBirds();
  Progression.quiet = false;
  setTimeout(() => Achievements.check(), 1500);

  if (typeof window !== 'undefined' && window.__MB) window.__MB.progression = api;
  return api;
}

const api = { Progression, Achievements, DailyMissions, Chests, Overlay, initProgression, CHEST_SOURCES, sweepChestSources };

export { Progression, Achievements, DailyMissions, Chests, Overlay };
export default initProgression;
