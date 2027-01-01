// EVENTOS Y SORPRESAS de nivel (3.0). Dueño final: agente "events". Prioridad 32.
// Contrato: docs/V3_SPEC.md §4. Definiciones: systems/events/*.js. Tabla y reglas: data/events.js.
//
// Fuentes de eventos:
//   1) level.events: [{type, when:{turn|afterShots|time}, chance?, seed?, ...cfg}]   (programados)
//   2) sorteo CONTROLADO por mundo (pickRandomEvent): máx. 1 por nivel, nunca en 1-1…1-3 ni jefes…
//   3) forzados: sys.force(type, cfg)  (QA: __MB.forceEvent)
// `when`:
//   {turn: n}        cuando el jugador va a apuntar su n-ésimo disparo (1 = el primero)
//   {afterShots: n}  al resolverse el n-ésimo disparo (antes de la siguiente pregunta; la partida espera)
//   {time: ms}       a los ms de reloj de juego (se dispara cuando el jugador apunta o el pájaro vuela)
//   chance (0..1)    probabilidad de que ocurra en esta partida (RNG con semilla)
//   (los de `turn` se lanzan con el pájaro ya cargado en el tirachinas: gancho onAimStart)
// CICLO: aviso previo OBLIGATORIO (def.telegraph → rótulo + avisos propios) → start() → update()/ganchos
//   → end() (al llamar this.finish(), al agotar `turns`, o al cerrar el nivel).
// SEMILLA: scene.eventSeed (init data `eventSeed`, o __MB.setEventSeed(n)); por defecto una nueva por
//   partida. this.rng es determinista para una misma semilla.
//
// AVISO: cartel con el icono de evento (ui/Telegraph.eventBanner) + avisos propios (anillos, flechas).
//   Mientras dura el aviso (y def.lockMs después) el tirachinas se bloquea y la cámara enseña el lugar
//   (def.focusX() → x de mundo) para que el niño VEA lo que pasa; luego vuelve y puede apuntar.
// NUNCA FRUSTRANTE: def.canRun() === false → se lanza def.fallback (p. ej. 'supplyDrop') en su lugar;
//   no empieza nada si la partida ya está ganada/perdida. Ajustes → «Sorpresas» (settings.randomEvents
//   === false) apaga SOLO el sorteo aleatorio; los eventos programados por el nivel siguen.
//
// API: sys.planned [{type, when, random, fired}], sys.active [instancias], sys.force(type, cfg, {telegraph}),
//      sys.seed, sys.history [tipos lanzados], sys.randomEnabled,
//      EventsSystem.lastRandom (último tipo aleatorio de la sesión: no se repite dos veces seguidas). Bus: onEvent(type, phase:'warn'|'start'|'end', inst).
//      EventBus: 'event:started' {type, levelId, random}.

import SaveManager from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import AudioManager from '../core/AudioManager.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import { GAME_W } from '../config/constants.js';
import { eventBanner } from '../ui/Telegraph.js';
import { EVENTS } from './events/index.js';
import { pickRandomEvent } from '../data/events.js';
import { makeRng, hashString } from './util.js';

/** Semilla fijada desde fuera para las próximas partidas (QA) */
let forcedSeed = null;
/** Último evento aleatorio de la sesión (para no repetir el mismo dos niveles seguidos) */
let lastRandom = null;

export default class EventsSystem {
  static systemName = 'EventsSystem';

  /** Fija la semilla de eventos/encuentros de las próximas partidas (null = aleatoria) */
  static setSeed(n) {
    forcedSeed = n == null ? null : Number(n) >>> 0;
    return forcedSeed;
  }

  static getSeed() {
    return forcedSeed;
  }

  static get lastRandom() {
    return lastRandom;
  }

  static set lastRandom(v) {
    lastRandom = v || null;
  }

  constructor(scene) {
    this.scene = scene;
    this.planned = [];
    this.active = [];
    this.history = [];
    this.aimLocks = 0;
    const given = scene.launchData && scene.launchData.eventSeed != null ? Number(scene.launchData.eventSeed) : forcedSeed;
    this.seeded = given != null;
    this.seed = given != null ? given >>> 0 : (Math.random() * 0xffffffff) >>> 0;
    scene.eventSeed = this.seed;
    this.rng = makeRng(this.seed ^ hashString('events'));
    this.randomEnabled = SaveManager.getSettings().randomEvents !== false;
  }

  create(scene, level) {
    if (scene.isTraining) return;
    for (const e of level.events || []) {
      if (!EVENTS[e.type]) {
        console.warn('[Events] evento desconocido:', e.type);
        continue;
      }
      const r = e.seed != null ? makeRng(e.seed) : this.rng;
      if (e.chance != null && !(r() < e.chance)) continue;
      this.planned.push({ ...e, when: e.when || { turn: 2 }, fired: false, random: false });
    }
    const isBoss = !!scene.boss || level.kind === 'boss' || !!level.boss;
    // con semilla fijada (QA) el sorteo es puro: no depende de lo que salió en la partida anterior
    const pick = pickRandomEvent(level, scene.worldId, this.rng, EVENTS, { mode: scene.mode, isBoss, enabled: this.randomEnabled, avoid: this.seeded ? null : lastRandom });
    if (pick) this.planned.push({ ...pick, fired: false });
  }

  // ---- disparadores ------------------------------------------------------------
  /** Pájaro cargado y listo: eventos de `turn` (n-ésimo disparo del jugador) */
  onAimStart(bird, turn) {
    // sorpresas CONTROLADAS: si esta partida ya trae un encuentro especial aleatorio, no se le suma
    // además un evento aleatorio (como mucho una sorpresa al azar por nivel)
    if (turn === 1 && this.planned.some((p) => p.random)) {
      const enc = this.encounters();
      if (enc && ((enc.planned || []).some((p) => p.random && !p.fired) || (enc.live || []).some((x) => x.random))) this.planned = this.planned.filter((p) => !p.random);
    }
    for (const p of this.planned) {
      if (p.fired || p.when.turn == null) continue;
      if (turn >= p.when.turn) this.fire(p);
    }
  }

  update(time) {
    const sc = this.scene;
    if (!this.planned.length || (sc.state !== 'AIM' && sc.state !== 'FLIGHT')) return;
    for (const p of this.planned) {
      if (p.fired || p.when.time == null || time < p.when.time) continue;
      const sl = sc.slingshot;
      // apuntando: se espera a que el pájaro esté cargado y el jugador no esté estirando la goma
      if (sc.state === 'AIM' && !(sl && sl.bird && sl.enabled && !sl.dragging)) continue;
      this.fire(p);
    }
  }

  onTurnResolved() {
    let wait = 0;
    let focusX = null;
    for (const p of this.planned) {
      if (p.fired || p.when.afterShots == null || (this.scene.shotsFired || 0) < p.when.afterShots) continue;
      const inst = this.fire(p);
      if (inst) {
        wait = Math.max(wait, (inst.warnMs || 0) + (inst.lockMs || 0) + 500);
        if (inst.focusAt != null) focusX = inst.focusAt;
      }
    }
    // duración por turnos de los eventos activos
    for (const inst of this.active.slice()) {
      if (inst.turnsLeft == null || !inst.started) continue;
      inst.turnsLeft--;
      if (inst.turnsLeft <= 0) inst.finish();
    }
    if (!wait) return null;
    return focusX != null ? { waitMs: wait, focusX: focusX - GAME_W / 2 } : { waitMs: wait };
  }

  fire(p) {
    p.fired = true;
    const { when, fired, random, chance, seed, ...cfg } = p;
    void when;
    void fired;
    void chance;
    void seed;
    return this.force(p.type, cfg, { random: !!random });
  }

  encounters() {
    const sm = this.scene.systems;
    return sm && typeof sm.get === 'function' ? sm.get('EncountersSystem') : null;
  }

  /** ¿Hay ahora mismo un cartel de encuentro en pantalla? (para no pisarlo con el nuestro) */
  encounterWarning() {
    const enc = this.encounters();
    return !!(enc && (enc.live || []).some((x) => !x.done && !x.enemy));
  }

  /** Un encuentro avisa mientras nuestro cartel está en pantalla: el nuestro baja para no taparse */
  onEncounter(id, phase) {
    if (phase !== 'warn') return;
    for (const inst of this.active) if (!inst.started && inst.banner && inst.banner.container.scene) inst.banner.container.y = 420;
  }

  // ---- bloqueo del tirachinas durante el aviso -----------------------------------
  /** Bloquea el tirachinas si el jugador puede apuntar y aún no ha empezado a estirar. true si bloqueó. */
  lockAim() {
    const sc = this.scene;
    const sl = sc.slingshot;
    if (sc.state !== 'AIM' || !sl || !sl.bird || sl.dragging) return false;
    if (this.aimLocks === 0 && !sl.enabled) return false; // lo tiene bloqueado otro (no es nuestro)
    if (this.aimLocks === 0) sl.disable();
    this.aimLocks++;
    return true;
  }

  unlockAim() {
    const sc = this.scene;
    if (this.aimLocks <= 0) return;
    this.aimLocks--;
    if (this.aimLocks > 0) return;
    const sl = sc.slingshot;
    if (sc.state === 'AIM' && sl && sl.bird && !sl.enabled && !sc.winPending) {
      sl.enable();
      if (sc.cameras.main.scrollX > 4) sc.panTo(0, 600);
    }
  }

  /** Crea la instancia de un tipo (sin lanzarla) */
  makeInstance(type, cfg, opts) {
    const def = EVENTS[type];
    const sc = this.scene;
    const sys = this;
    const base = { scene: sc, api: sc.api, cfg: { type, ...cfg }, level: sc.level, rng: makeRng(this.seed ^ hashString(type) ^ (this.history.length + 1)), eventType: type, random: !!opts.random, started: false, ended: false };
    // la instancia es UN solo objeto (estado compartido entre start/update/ganchos/end); entra en el
    // bus cuando el evento empieza de verdad (tras el aviso)
    const inst = Object.assign(Object.create(def), base);
    inst.finish = () => sys.end(inst);
    return inst;
  }

  /** Lanza un evento ya (con su aviso). opts.telegraph === false lo arranca sin aviso (solo QA). */
  force(type, cfg = {}, opts = {}) {
    let def = EVENTS[type];
    const asked = type;
    const sc = this.scene;
    if (!def) {
      console.warn('[Events] evento desconocido:', type);
      return null;
    }
    if (sc.state === 'WIN' || sc.state === 'LOSE' || sc.winPending) return null;
    const sys = this;
    let inst = this.makeInstance(type, cfg, opts);
    // ¿puede ocurrir aquí? (p. ej. no hay ninguna estructura que mover) → evento de reserva
    for (let guard = 0; guard < 3 && typeof def.canRun === 'function'; guard++) {
      let ok = false;
      try {
        ok = def.canRun.call(inst, inst.cfg) !== false;
      } catch (e) {
        console.error('[Events] error en canRun de', type, e);
      }
      if (ok) break;
      const fb = def.fallback && EVENTS[def.fallback] ? def.fallback : null;
      if (!fb) return null;
      type = fb;
      def = EVENTS[fb];
      inst = this.makeInstance(fb, {}, opts);
      inst.fallbackOf = asked;
    }
    const turns = inst.cfg.turns ?? def.turns;
    inst.turnsLeft = turns != null ? Number(turns) : null;
    this.active.push(inst);
    this.history.push(type);
    if (inst.random) lastRandom = type;
    // AVISO PREVIO (obligatorio)
    let tg = typeof def.telegraph === 'function' ? def.telegraph.call(inst, inst.cfg) : def.telegraph;
    if (!tg) {
      console.warn(`[Events] el evento "${type}" no define telegraph: se usa el aviso genérico`);
      tg = { text: `¡${def.label || 'Sorpresa'}!`, ms: 1400 };
    }
    const ms = opts.telegraph === false ? 0 : tg.ms ?? 1500;
    inst.warnMs = ms;
    inst.lockMs = ms > 0 ? (inst.cfg.lockMs ?? inst.lockMs ?? 500) : 0;
    try {
      inst.focusAt = typeof def.focusX === 'function' ? def.focusX.call(inst) : null;
    } catch (e) {
      inst.focusAt = null;
    }
    const locked = ms > 0 && this.lockAim();
    if (locked && inst.focusAt != null) sc.panTo(inst.focusAt - GAME_W / 2, 450);
    const release = () => {
      if (!locked || inst.released) return;
      inst.released = true;
      sys.unlockAim();
    };
    inst.releaseAim = release;
    const begin = () => {
      if (inst.ended || !sc.sys.isActive()) return;
      if (sc.state === 'WIN' || sc.state === 'LOSE' || sc.winPending) return sys.end(inst);
      inst.started = true;
      try {
        if (typeof def.start === 'function') def.start.call(inst, sc, inst.cfg);
      } catch (e) {
        console.error('[Events] error al empezar', type, e);
        return sys.end(inst);
      }
      if (locked) sc.time.delayedCall(inst.lockMs, release);
      EventBus.emit('event:started', { type, levelId: sc.level.id, random: inst.random });
      if (!sc.isTraining && sc.mode !== 'challenge') {
        const st = SaveManager.get().exploration.stats;
        st.events[type] = (st.events[type] || 0) + 1;
      }
      if (inst.ended) {
        // evento instantáneo (terminó dentro de start): se avisa igual al bus
        sc.systems.call('onEvent', type, 'start', inst);
        sc.systems.call('onEvent', type, 'end', inst);
        return;
      }
      sc.systems.add(inst, { priority: 33, name: `event:${type}` });
      sc.systems.call('onEvent', type, 'start', inst);
    };
    if (ms > 0) {
      AudioManager.play(tg.sfx || 'v3_event_alert', { minGap: 0.2 });
      const icon = PlaceholderFactory.ensure(sc, tg.icon || def.icon || 'icon_event');
      inst.banner = eventBanner(sc, tg.text, { ms, icon, color: tg.color, stroke: tg.stroke, y: tg.y || (this.encounterWarning() ? 420 : 250), accent: tg.accent });
      try {
        if (typeof tg.warn === 'function') tg.warn(inst);
      } catch (e) {
        console.error('[Events] error en el aviso de', type, e);
      }
      sc.systems.call('onEvent', type, 'warn', inst);
      sc.time.delayedCall(ms, begin);
    } else begin();
    return inst;
  }

  end(inst) {
    if (!inst || inst.ended) return;
    inst.ended = true;
    this.active = this.active.filter((i) => i !== inst);
    const sc = this.scene;
    if (sc.systems) sc.systems.remove(inst);
    try {
      if (inst.started && typeof inst.end === 'function') inst.end();
    } catch (e) {
      console.error('[Events] error al terminar', inst.eventType, e);
    }
    if (inst.closing) {
      if (inst.banner) inst.banner.cancel();
    } else if (inst.releaseAim && !inst.started) inst.releaseAim();
    if (sc.systems && !sc.systems.destroyed) sc.systems.call('onEvent', inst.eventType, 'end', inst);
  }

  destroy() {
    // inst.closing = true → el nivel se cierra: end() debe destruir sin animaciones
    for (const inst of this.active.slice()) {
      inst.closing = true;
      this.end(inst);
    }
    this.planned = [];
    this.aimLocks = 0;
  }
}
