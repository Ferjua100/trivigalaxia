// DESAFÍOS LEGENDARIOS (4.0, petición §12) — MOTOR. Dueño: agente `profile-ranks`.
// Catálogo y niveles: data/legendary.js. Pantalla: scenes/LegendaryChallengesScene.js.
//
// Cada reto se juega con el modo inyectable 'legendary' (core/Modes.js):
//   scene.start('Game', { mode: 'legendary', run: { id, step, seed, bird?, boss?, variant? } })
// y sus REGLAS las aplica dentro de la partida el sistema `LegendaryRules` (bus de ganchos de GameScene), que
// además enseña una ficha en el HUD con el estado del reto.
//
//   Legendary.init()                         oyentes (idempotente); lo llama Profile.init
//   Legendary.list() → [{…def, state: {current, target, done, attempts, wins, bestTime}, locked: motivo | null}]
//   Legendary.options(id) → [{id, name, texture, locked?}]      lo que se puede elegir (pájaro o jefe)
//   Legendary.canStart(id) → motivo (texto) | null
//   Legendary.start(scene, id, {bird, boss}) → bool             lanza el reto (apunta el intento)
//   Legendary.complete(id, extra?) → bool (true si es la primera vez)   recompensas + 'legendary:completed'
//   Legendary.doneCount() · Legendary.state()
// Guardado: save.endgame.legendary[id] = {done, ts, progress, attempts, wins, bestTime}.
// Eventos: 'legendary:started' {id} · 'legendary:progress' {id, progress, target} · 'legendary:completed' {id, first}
//          · 'legendary:failed' {id, reason}.
// QA (window.__MB): Legendary, legendary(), startLegendary(id, opts), legendaryRules() (estado del reto en curso),
//          legendaryHit(motivo) (simula un golpe del jefe en «Intocable»), legendaryTime(ms) (adelanta el reloj).

import SaveManager from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import Modes from '../core/Modes.js';
import AudioManager from '../core/AudioManager.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import { GAME_W, DEPTHS, FONTS } from '../config/constants.js';
import { LEGENDARY_CHALLENGES, getLegendary, legendaryState, legendaryDoneCount, buildLegendaryLevel, LEGEND_TIME_LIMIT_MS, STREAK_TRIES, STREAK_TARGET, CAMPAIGN_BOSS_WORLDS, TWO_SHOT_LAYOUTS } from '../data/legendary.js';
import { BIRDS, getBird } from '../data/birds.js';
import { getLevel, getFinalLevelIndex } from '../data/levels/index.js';
import { getEndgameBoss, ENDGAME_BOSSES } from '../data/endgameBosses.js';
import { getWorld } from '../data/worlds.js';
import { isWorldComplete } from '../ui/MapProgress.js';
import { bossInfo } from '../entities/bosses/index.js';
import Progression from './Progression.js';
import Endgame from './Endgame.js';
import { Overlay } from '../scenes/OverlayScene.js';

const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const XP_FIRST = 80; // Profile.XP.legendaryChallenge
const XP_REPEAT = 20;

function sec(s = SaveManager.get()) {
  if (!obj(s.endgame)) s.endgame = {};
  if (!obj(s.endgame.legendary)) s.endgame.legendary = {};
  return s.endgame.legendary;
}
function entry(s, id) {
  const l = sec(s);
  if (!obj(l[id])) l[id] = { done: false, ts: 0, progress: 0 };
  return l[id];
}
const fmt = (ms) => {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

// =====================================================================================================================
// SISTEMA DE REGLAS dentro de la partida
// =====================================================================================================================
export class LegendaryRules {
  static systemName = 'LegendaryRules';

  constructor(scene, run, def) {
    this.scene = scene;
    this.run = run || {};
    this.def = def;
    this.id = def.id;
    this.hits = 0; // «Intocable»
    this.streak = 0; // «Racha imparable»
    this.bestStreak = 0;
    this.tries = STREAK_TRIES;
    this.won = false;
    this.doomed = null; // motivo de derrota pendiente (se aplica cuando no hay explicación en pantalla)
    this.doomAt = 0;
    this.t0 = null; // «Contrarreloj»: reloj de juego en la primera pregunta
    this.skew = 0; // QA: adelanto del reloj
    this.warned = false;
    this.lastTick = -1;
    this.patched = [];
    this.notes = [];
    this.buildChip();
    this.setup();
  }

  // ---- ficha del HUD ---------------------------------------------------------------------------------------------
  buildChip() {
    const s = this.scene;
    const w = 340;
    const h = 68;
    // debajo de la ficha de racha del HUD (y ≈ 125) y a la derecha del panel de preguntas
    const c = s.add.container(GAME_W - 30 - w / 2, 206).setDepth(DEPTHS.hud + 1).setScrollFactor(0);
    const g = s.add.graphics();
    g.fillStyle(0x000000, 0.25).fillRoundedRect(-w / 2, -h / 2 + 5, w, h, 20);
    g.fillStyle(0x5d3a1a, 1).fillRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, 22);
    g.fillStyle(0xfff6e5, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 18);
    PlaceholderFactory.ensure(s, this.def.icon);
    const icon = s.add.image(-w / 2 + 38, 0, s.textures.exists(this.def.icon) ? this.def.icon : 'mode_legendary');
    const src = icon.texture.getSourceImage();
    icon.setScale(52 / Math.max(src.width || 1, src.height || 1));
    this.chipTitle = s.add.text(-w / 2 + 74, -15, this.def.name, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '19px', color: '#8A5A2B' }).setOrigin(0, 0.5);
    this.chipValue = s.add.text(-w / 2 + 74, 13, '', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '25px', color: '#2B2D42' }).setOrigin(0, 0.5);
    c.add([g, icon, this.chipTitle, this.chipValue]);
    c.list.forEach((o) => o.setScrollFactor && o.setScrollFactor(0));
    c.isUi = true;
    this.chip = c;
  }

  setChip(text, color = '#2B2D42') {
    if (!this.chipValue || !this.chipValue.active) return;
    if (this.chipValue.text !== text) {
      this.chipValue.setText(text);
      this.chipValue.setScale(Math.min(1, 250 / Math.max(1, this.chipValue.width)));
    }
    this.chipValue.setColor(color);
  }

  pulse() {
    if (!this.chip || !this.chip.active) return;
    this.scene.tweens.add({ targets: this.chip, scale: 1.12, duration: 120, yoyo: true, ease: 'Sine.easeOut' });
  }

  // ---- montaje de cada reto ---------------------------------------------------------------------------------------
  setup() {
    const s = this.scene;
    const r = this.run;
    switch (this.id) {
      case 'one_bird_five':
        this.setChip(`Nivel ${(r.step || 0) + 1} de 5 · ${getBird(r.bird || 'red').name}`);
        break;
      case 'elite_gauntlet':
        this.setChip(`Élite ${(r.step || 0) + 1} de 4`);
        break;
      case 'no_abilities': {
        this.setChip(`Nivel ${(r.step || 0) + 1} de 3 · sin habilidades`);
        // las habilidades están DESACTIVADAS: tocar la pantalla en vuelo no hace nada (aviso suave, una vez por tiro)
        s.abilityHintShown = true;
        const orig = s.tryAbility;
        let lastWarn = -9999;
        s.tryAbility = () => {
          const t = s.gameTime || 0;
          if (s.state === 'FLIGHT' && !s.paused && t - lastWarn > 2500) {
            lastWarn = t;
            s.api.toast('En este reto no hay habilidades especiales', { duration: 1300, y: 200 });
          }
          return false;
        };
        this.patched.push(() => delete s.tryAbility); // vuelve el método de la clase
        break;
      }
      case 'two_shots':
        this.setChip('Quedan 2 tiros');
        break;
      case 'streak_20':
        this.refreshStreak();
        break;
      case 'legend_boss_time':
        this.setChip(fmt(LEGEND_TIME_LIMIT_MS));
        break;
      case 'boss_no_damage': {
        this.setChip('Escudo intacto', '#1E9E54');
        // (c) quedarse sin pájaros: los refuerzos del jefe cuentan como un golpe
        const orig = s.addBirds;
        s.addBirds = (ids) => {
          if (ids && ids.length && this.bossAlive()) this.hit('refuerzos');
          return orig.call(s, ids);
        };
        this.patched.push(() => delete s.addBirds); // vuelve el método de la clase
        break;
      }
      default:
        break;
    }
  }

  bossAlive() {
    const b = this.scene.boss;
    return !!(b && !b.dead && !b.defeating);
  }

  refreshStreak() {
    this.setChip(`${this.streak} / ${STREAK_TARGET} · intentos: ${this.tries}`, this.streak >= 15 ? '#1E9E54' : '#2B2D42');
  }

  // ---- «Intocable»: golpes ---------------------------------------------------------------------------------------
  hit(reason = 'golpe') {
    if (this.id !== 'boss_no_damage' || this.doomed || this.won) return;
    const s = this.scene;
    if (s.state === 'WIN' || s.state === 'LOSE') return;
    this.hits++;
    this.lastHit = reason;
    AudioManager.play('pf_shield', { intensity: 0.9 });
    this.pulse();
    const why = reason === 'fallo' ? 'El jefe contraataca' : reason === 'refuerzos' ? 'Te has quedado sin pájaros' : 'El jefe ha alcanzado a tu pájaro';
    if (this.hits === 1) {
      this.setChip('Escudo roto', '#C73A3F');
      this.note(() => {
        s.api.banner('¡Escudo roto!', { color: '#FFD54F', stroke: '#8A2B2B', size: 60, ms: 1500, y: 250 });
        s.api.toast(`${why}. ¡Que no te toquen otra vez!`, { duration: 2200, y: 330 });
      });
    } else {
      this.setChip('Te han tocado', '#C73A3F');
      this.doom('hit', `${why}: esta vez no has sido intocable.`);
    }
  }

  /** Aviso del reto: espera a que NO haya una explicación matemática en pantalla (nunca se tapa) */
  note(fn) {
    this.notes.push({ fn, at: (this.scene.gameTime || 0) + 200 });
  }

  /** Derrota del reto: se aplica en cuanto no haya una explicación matemática en pantalla */
  doom(reason, text) {
    if (this.doomed) return;
    this.doomed = reason;
    this.doomText = text;
    this.doomAt = (this.scene.gameTime || 0) + 900;
  }

  // ---- ganchos del bus --------------------------------------------------------------------------------------------
  onQuestion() {
    if (this.t0 == null) this.t0 = this.scene.gameTime || 0;
  }

  onAnswer({ correct, shielded } = {}) {
    const s = this.scene;
    if (this.id === 'boss_no_damage') {
      // (a) un fallo con el jefe en pie = su contraataque
      if (!correct && !shielded && this.bossAlive()) this.hit('fallo');
      return;
    }
    if (this.id !== 'streak_20') return;
    if (correct) {
      this.streak++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      Legendary.setProgress('streak_20', this.bestStreak);
      if (this.streak >= STREAK_TARGET) {
        this.won = true;
        s.api.banner(`¡${STREAK_TARGET} seguidas!`, { color: '#FFD54F', stroke: '#1E6E3A', size: 68, ms: 1600, y: 250 });
      } else if (this.streak === 10 || this.streak === 15) s.api.toast(`¡${this.streak} seguidas! Ya queda menos`, { duration: 1500, y: 200 });
      this.pulse();
    } else if (!shielded) {
      const had = this.streak;
      this.streak = 0;
      this.tries--;
      if (this.tries <= 0) this.doom('tries', `Tu mejor racha ha sido de ${this.bestStreak}. ¡La próxima será la buena!`);
      else {
        const left = this.tries;
        this.note(() => s.api.toast(had > 0 ? `La racha vuelve a cero. Te quedan ${left} ${left === 1 ? 'intento' : 'intentos'}` : `Te quedan ${left} ${left === 1 ? 'intento' : 'intentos'}`, { duration: 2000, y: 200 }));
      }
    }
    this.refreshStreak();
    this.refill();
  }

  /** «Racha imparable»: la arena nunca se queda sin pájaros ni sin gremlins */
  refill() {
    if (this.id !== 'streak_20' || this.won) return;
    const s = this.scene;
    if (s.state === 'WIN' || s.state === 'LOSE') return;
    if (s.waitingBirds.length < 2) {
      const pool = ['red', 'yellow', 'red', 'blue'];
      this.birdIdx = (this.birdIdx || 0) + 1;
      s.addBirds([pool[this.birdIdx % pool.length], pool[(this.birdIdx + 1) % pool.length]]);
    }
    const alive = s.enemies.filter((e) => !e.dead).length;
    for (let i = alive; i < 3; i++) {
      const spot = s.api.findGroundSpot(30, { minX: 1300, maxX: 2150 });
      if (!spot) break;
      s.api.spawnEnemy({ type: i === 0 && this.bestStreak >= 8 ? 'bucket' : 'basic', x: spot.x, y: spot.y });
    }
  }

  objectiveMet() {
    // la arena solo se gana con la racha; los demás retos usan la regla normal (no quedan enemigos)
    return this.id === 'streak_20' ? this.won : undefined;
  }

  onLaunch(bird) {
    const s = this.scene;
    if (!bird || bird.isClone) return;
    if (this.id === 'two_shots') {
      const left = Math.max(0, 2 - (s.shotsFired || 0));
      this.setChip(left === 1 ? 'Queda 1 tiro' : left === 0 ? 'Último tiro lanzado' : `Quedan ${left} tiros`);
    }
    if (this.id === 'boss_no_damage') {
      // (b) un ataque que congela o frena al pájaro en vuelo. Las congelaciones largas que se hace el propio
      // pájaro con su habilidad (≥ 10 s) no son ataques.
      const wrap = (name) => {
        const orig = bird[name];
        if (typeof orig !== 'function' || orig.__lg) return;
        const fn = (...args) => {
          const r = orig.apply(bird, args);
          const own = name === 'freeze' && bird.abilityUsed && Number(args[0]) >= 10000;
          if (r && !own && bird.state === 'flying') this.hit('ataque');
          return r;
        };
        fn.__lg = true;
        bird[name] = fn;
      };
      wrap('freeze');
      wrap('slow');
    }
  }

  onTurnResolved() {
    this.refill();
  }

  update() {
    const s = this.scene;
    const t = s.gameTime || 0;
    if (this.id === 'legend_boss_time' && this.t0 != null && !this.doomed && s.state !== 'WIN' && s.state !== 'LOSE') {
      const left = LEGEND_TIME_LIMIT_MS - (t - this.t0) - this.skew;
      const tick = Math.ceil(left / 1000);
      if (tick !== this.lastTick) {
        this.lastTick = tick;
        this.setChip(fmt(left), left <= 60000 ? '#C73A3F' : '#2B2D42');
        if (left <= 60000 && !this.warned) {
          this.warned = true;
          s.api.banner('¡Queda un minuto!', { color: '#FFD54F', stroke: '#8A2B2B', size: 56, ms: 1500, y: 250 });
          AudioManager.play('pf_tick', { intensity: 0.8 });
          this.pulse();
        }
        if (left <= 10000 && left > 0) AudioManager.play('pf_tick', { intensity: 0.5 });
      }
      if (left <= 0 && this.bossAlive()) this.doom('time', 'Se ha acabado el tiempo. ¡Casi lo tienes!');
    }
    if (this.notes.length && !s.explanation && s.state !== 'EXPLAIN' && s.state !== 'WIN' && s.state !== 'LOSE' && t >= this.notes[0].at) {
      const n = this.notes.shift();
      if (!this.doomed) n.fn();
    }
    // derrota pendiente: nunca encima de la explicación visual de un fallo
    if (this.doomed && !this.failed && t >= this.doomAt && !s.explanation && s.state !== 'EXPLAIN' && s.state !== 'WIN' && s.state !== 'LOSE' && !(s.boss && s.boss.defeating)) {
      this.failed = true;
      try {
        if (s.questionPanel && s.questionPanel.destroyNow) s.questionPanel.destroyNow();
      } catch (e) {
        /* sin panel */
      }
      s.api.banner(this.doomed === 'time' ? '¡Tiempo!' : this.doomed === 'tries' ? '¡Sin intentos!' : '¡Te han tocado!', { color: '#FFFFFF', stroke: '#8A2B2B', size: 64, ms: 1400, y: 250 });
      if (this.doomText) s.api.toast(this.doomText, { duration: 2600, y: 340 });
      EventBus.emit('legendary:failed', { id: this.id, reason: this.doomed });
      s.time.delayedCall(1300, () => s.lose());
    }
  }

  /** Tiempo de reloj gastado en el «Contrarreloj» */
  elapsed() {
    return this.t0 == null ? 0 : Math.max(0, (this.scene.gameTime || 0) - this.t0 + this.skew);
  }

  qa() {
    return { id: this.id, run: this.run, hits: this.hits, lastHit: this.lastHit || null, streak: this.streak, bestStreak: this.bestStreak, tries: this.tries, won: this.won, doomed: this.doomed, elapsed: Math.round(this.elapsed()), limit: LEGEND_TIME_LIMIT_MS, chip: this.chipValue && this.chipValue.active ? this.chipValue.text : '' };
  }

  destroy() {
    this.patched.forEach((undo) => {
      try {
        undo();
      } catch (e) {
        /* la escena ya se cerró */
      }
    });
    this.patched = [];
    if (this.chip && this.chip.active) this.chip.destroy(true);
    this.chip = this.chipTitle = this.chipValue = null;
  }
}

// =====================================================================================================================
// NÚCLEO
// =====================================================================================================================
let initialized = false;
let activeRules = null;

/** Nombre y dibujo del jefe de un reto: 'w5' (jefe final del mundo 5) o un id de jefe 4.0 */
function bossOption(key) {
  const m = /^w(\d+)$/.exec(key);
  if (m) {
    const w = Number(m[1]);
    const lv = getLevel(w, getFinalLevelIndex(w));
    const e = lv && (lv.enemies || []).find((x) => x.type === 'boss');
    const info = bossInfo(e && e.bossType);
    const world = getWorld(w);
    return { id: key, name: (e && e.bossName) || info.name, texture: info.texture, sub: world ? world.name : `Mundo ${w}`, locked: isWorldComplete(w) ? null : `Vence antes a este jefe en el mundo ${w}` };
  }
  const b = getEndgameBoss(key);
  if (!b) return null;
  const beaten = ((SaveManager.get().album || {}).bossWins || {})[key];
  const open = b.kind === 'lair' ? Endgame.isLairUnlocked(key) : !!(beaten && beaten.wins > 0) || !!(SaveManager.get().endgame || {}).unlockAll;
  return { id: key, name: b.name, texture: b.texture, sub: b.kind === 'lair' ? 'Guarida' : 'Jefe final', locked: open ? null : b.kind === 'lair' ? 'Abre antes su guarida' : 'Vence antes a este jefe' };
}

const Legendary = {
  LIST: LEGENDARY_CHALLENGES,
  TIME_LIMIT_MS: LEGEND_TIME_LIMIT_MS,

  init() {
    if (initialized) return this;
    initialized = true;
    // racha de 20 conseguida en cualquier otro modo (álbum matemático) y guardados que ya lo cumplían
    EventBus.on('answer', (ev = {}) => {
      // (en la propia arena de «Racha imparable» lo registra la victoria del reto: sin doble conteo)
      if (activeRules && activeRules.id === 'streak_20') return;
      if (ev.correct && ((SaveManager.get().math || {}).bestStreak || 0) >= STREAK_TARGET && !this.isDone('streak_20')) setTimeout(() => this.sweep(), 0);
    });
    setTimeout(() => this.sweep({ silent: true }), 1500);
    return this;
  },

  /** Retos que el guardado ya cumple pero aún no tienen su recompensa (p. ej. racha de 20 en campaña) */
  sweep({ silent = false } = {}) {
    const s = SaveManager.get();
    const out = [];
    for (const def of LEGENDARY_CHALLENGES) {
      const st = sec(s)[def.id] || {};
      if (!st.done && legendaryState(def, s).done && this.complete(def.id, { silent })) out.push(def.id);
    }
    return out;
  },

  isDone(id) {
    return !!(sec()[id] || {}).done;
  },
  doneCount() {
    return legendaryDoneCount(SaveManager.get());
  },

  /** Motivo por el que un reto aún no se puede jugar (null = se puede) */
  canStart(id) {
    const def = getLegendary(id);
    if (!def) return 'Este reto no existe';
    if (!Endgame.isUnlocked() && !(SaveManager.get().endgame || {}).unlockAll) return 'Completa la aventura principal para abrir los desafíos legendarios';
    if (def.pick === 'legendBoss' && !this.options(id).some((o) => !o.locked)) return 'Completa El Abismo de los Titanes para abrir la primera guarida';
    return null;
  },

  list() {
    const s = SaveManager.get();
    return LEGENDARY_CHALLENGES.map((def) => ({ ...def, state: legendaryState(def, s), locked: this.canStart(def.id) }));
  },

  options(id) {
    const def = getLegendary(id);
    if (!def || !def.pick) return [];
    if (def.pick === 'bird') {
      const unlocked = SaveManager.get().birds.unlocked || ['red'];
      return BIRDS.filter((b) => unlocked.includes(b.id)).map((b) => ({ id: b.id, name: b.name, texture: b.texture, sub: b.abilityName || '', bird: true }));
    }
    if (def.pick === 'legendBoss') return ENDGAME_BOSSES.filter((b) => b.kind === 'lair').map((b) => bossOption(b.id)).filter(Boolean);
    return [...CAMPAIGN_BOSS_WORLDS.map((w) => bossOption(`w${w}`)), ...ENDGAME_BOSSES.map((b) => bossOption(b.id))].filter(Boolean);
  },

  /** Datos de lanzamiento del primer paso de un reto */
  firstRun(id, { bird, boss } = {}) {
    const def = getLegendary(id);
    if (!def) return null;
    const st = sec()[id] || {};
    const run = { id, step: 0, seed: 1 + Math.floor(Math.random() * 99999) };
    if (def.pick === 'bird') run.bird = this.options(id).some((o) => o.id === bird) ? bird : 'red';
    if (def.pick === 'boss' || def.pick === 'legendBoss') {
      const opts = this.options(id).filter((o) => !o.locked);
      const pick = opts.find((o) => o.id === boss) || opts[0];
      if (!pick) return null;
      run.boss = pick.id;
    }
    if (id === 'two_shots') run.variant = (st.attempts || 0) % TWO_SHOT_LAYOUTS.length;
    return run;
  },

  start(scene, id, opts = {}) {
    if (this.canStart(id)) return false;
    const run = opts.run || this.firstRun(id, opts);
    if (!run || !buildLegendaryLevel(run)) return false;
    EventBus.emit('legendary:started', { id });
    scene.scene.start('Game', { mode: 'legendary', run });
    return true;
  },

  /** Guarda la mejor marca de un reto (nunca baja) */
  setProgress(id, n) {
    const def = getLegendary(id);
    if (!def) return 0;
    const cur = Number((sec()[id] || {}).progress) || 0;
    const v = Math.min(def.target, Math.max(cur, Math.round(Number(n) || 0)));
    if (v !== cur) {
      SaveManager.update((s) => (entry(s, id).progress = v));
      EventBus.emit('legendary:progress', { id, progress: v, target: def.target });
    }
    return v;
  },

  /** Reto superado. La primera vez: monedas, gemas, XP, título (Profile.check) y cofre (progression/index.js). */
  complete(id, { silent = false, timeMs = 0 } = {}) {
    const def = getLegendary(id);
    if (!def) return false;
    const first = !this.isDone(id);
    SaveManager.update((s) => {
      const e = entry(s, id);
      e.wins = (e.wins || 0) + 1;
      e.progress = def.target;
      if (timeMs > 0 && (!e.bestTime || timeMs < e.bestTime)) e.bestTime = Math.round(timeMs);
      if (first) {
        e.done = true;
        e.ts = Date.now();
      }
    });
    if (first) {
      const r = def.reward || {};
      if (r.coins) Progression.addCoins(r.coins, 'legendary');
      if (r.gems) Progression.addGems(r.gems, 'legendary');
      Progression.addXP(XP_FIRST, 'legendary');
      if (!silent && !Progression.quiet) {
        AudioManager.play('pf_challenge', { intensity: 1 });
        Overlay.notify({ kind: 'legendary', title: '¡Desafío superado!', text: def.name, icon: 'icon_trophy4', color: 0xffc93c });
      }
    } else Progression.addXP(XP_REPEAT, 'legendary');
    EventBus.emit('legendary:completed', { id, first });
    return first;
  },

  rules() {
    return activeRules;
  },

  state() {
    const s = SaveManager.get();
    return { done: this.doneCount(), total: LEGENDARY_CHALLENGES.length, challenges: LEGENDARY_CHALLENGES.map((d) => ({ id: d.id, ...legendaryState(d, s), locked: this.canStart(d.id) })), save: JSON.parse(JSON.stringify(sec(s))) };
  },
};

// =====================================================================================================================
// MODO 'legendary'
// =====================================================================================================================
const EXIT = { scene: 'LegendaryChallenges', data: {}, label: 'Desafíos' };

Modes.register('legendary', {
  label: 'Desafío legendario',
  buildLevel: (data) => buildLegendaryLevel(data.run || {}),
  worldId: (data, level) => level.world || 11,
  onStart(scene) {
    const def = getLegendary((scene.run || {}).id);
    if (!def) return;
    // cada tanda (primer paso) cuenta como un intento
    if (!(scene.run.step > 0)) {
      SaveManager.update((s) => {
        const e = entry(s, def.id);
        e.attempts = (e.attempts || 0) + 1;
      });
    }
    activeRules = scene.systems.add(new LegendaryRules(scene, scene.run, def), { name: LegendaryRules.systemName, priority: 60 });
    scene.events.once('shutdown', () => {
      if (activeRules && activeRules.scene === scene) activeRules = null;
    });
  },
  onWin(result, scene) {
    const run = result.run || {};
    const def = getLegendary(run.id);
    if (!def) return;
    const rules = scene.systems.get(LegendaryRules.systemName);
    const step = (run.step || 0) + 1;
    const stages = def.stages || 1;
    const info = { id: def.id, name: def.name, step, stages, done: false, first: false };
    if (step < stages) {
      Legendary.setProgress(def.id, step);
    } else {
      const timeMs = def.id === 'legend_boss_time' && rules ? rules.elapsed() : 0;
      info.done = true;
      info.first = Legendary.complete(def.id, { timeMs });
      info.timeMs = timeMs;
      if (info.first) {
        const r = def.reward || {};
        if (r.coins) info.coins = r.coins;
        if (r.chest) result.rewards.push({ type: 'chest', id: `legendary:${def.id}`, tier: r.chest, name: 'Cofre épico del desafío', texture: `chest_${r.chest}_closed` });
      }
    }
    result.extra.legendary = info;
    result.isNewBest = info.first;
  },
  onLose(info) {
    const run = info.run || {};
    const def = getLegendary(run.id);
    if (!def) return;
    // los retos de varias partidas seguidas guardan hasta dónde se llegó
    if (def.stages) Legendary.setProgress(def.id, run.step || 0);
    // los retos que se pierden «por nivel» (sin pájaros) también avisan; los de regla propia ya emitieron su motivo
    if (!(activeRules && activeRules.failed)) EventBus.emit('legendary:failed', { id: def.id, reason: 'level' });
    info.extra = { ...(info.extra || {}), legendary: { id: def.id, name: def.name, step: run.step || 0, stages: def.stages || 1 } };
  },
  nav(data, outcome, result) {
    const run = data.run || {};
    const def = getLegendary(run.id);
    const stages = (def && def.stages) || 1;
    const again = Legendary.firstRun(run.id, { bird: run.bird, boss: run.boss });
    // «Repetir» empieza el reto desde el principio (otra tanda): los retos son de partidas SEGUIDAS
    const retry = again ? { scene: 'Game', data: { mode: 'legendary', run: outcome === 'pause' && stages === 1 ? run : again }, label: stages > 1 ? 'Reiniciar' : 'Repetir' } : null;
    let next = null;
    if (outcome === 'win' && (run.step || 0) + 1 < stages) next = { scene: 'Game', data: { mode: 'legendary', run: { ...run, step: (run.step || 0) + 1 } }, label: 'Siguiente' };
    return { exit: EXIT, retry: outcome === 'win' && next ? null : retry, next };
  },
});

// ---- QA -------------------------------------------------------------------------------------------------------------
EventBus.on('qa:ready', (MB) =>
  Object.assign(MB, {
    Legendary,
    legendary: () => Legendary.state(),
    /** Lanza un reto desde cualquier escena: startLegendary('one_bird_five', {bird: 'blue', step: 3}) */
    startLegendary(id, opts = {}) {
      const game = MB.game || (window.__MB && window.__MB.game);
      const sc = game && game.scene.getScenes(true).find((x) => x.scene.key !== 'Overlay');
      if (!sc) return false;
      const run = Legendary.firstRun(id, opts);
      if (!run) return false;
      if (opts.step != null) run.step = opts.step;
      if (opts.seed != null) run.seed = opts.seed;
      if (opts.variant != null) run.variant = opts.variant;
      return Legendary.start(sc, id, { run });
    },
    legendaryRules: () => (activeRules ? activeRules.qa() : null),
    legendaryHit: (reason = 'ataque') => (activeRules ? (activeRules.hit(reason), activeRules.qa()) : null),
    legendaryTime: (ms) => (activeRules ? ((activeRules.skew += Number(ms) || 0), activeRules.qa()) : null),
  }),
);

export default Legendary;
export { Legendary };
