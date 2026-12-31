// ENCUENTROS ESPECIALES (3.0). Prioridad 34. Completado por el agente "enemies-b" (petición §7).
// Contrato: docs/V3_SPEC.md §5. Datos y reglas: data/encounters.js. Enemigos: data/enemies/encounters.js,
// comportamientos propios: entities/behaviors/encounters.js.
//
// Fuentes: level.encounters (programados: {id, when:{turn} | {structure:'tag'}, pos?}), sorteo
// controlado (pickRandomEncounter: máx. 1 por nivel, tabla por mundo, nunca en 1-1…1-3 ni jefes) y
// forzados (sys.force(id, {pos}) / __MB.forceEncounter(id)). Mismo RNG con semilla que los eventos.
//
// Qué hace el sistema por cada encuentro:
//  - NUNCA dos a la vez: si ya hay uno activo, force() devuelve null y los programados esperan;
//  - aviso previo (rótulo + anillo donde va a aparecer) y aparición del enemigo (def.enemy);
//    `entrance:'sky'` (ogro): cae del cielo y su pisotón sacude los bloques cercanos;
//  - `optional` (por defecto true): no hace falta vencerlo. Huye solo si es el último enemigo que
//    queda, si se acaban los pájaros, o tras `fleeAfterTurns` disparos (avisa en el anterior) → la
//    partida se gana igual;
//  - `onlyBird` (gólem del candado): solo le hace daño ese pájaro. Se elige uno que el jugador TODAVÍA
//    tiene en la cola (si no hay, llega de regalo), su dibujo flota sobre el enemigo y los demás rebotan
//    con el mensaje «¡Solo X!». Si ese pájaro se gasta sin vencerlo, el gólem se marcha;
//  - `chest` (guardián misterioso): aparece con un cofre; al vencerlo el cofre se ABRE (animación +
//    monedas); si huye, se lo lleva;
//  - premios: `discover` la primera vez que se VE (se guarda al momento, entra en el álbum de enemigos
//    vía RewardsSystem), `reward` al vencerlo (monedas del nivel + gemas) y `first` la primera vez que
//    se le vence; save.exploration.encounters[id] = {seen, defeated, t}, EventBus 'encounter:seen' /
//    'encounter:defeated' y result.rewards.push({type:'encounter', id}) al ganar.
//
// API: sys.planned, sys.live [{id, def, enemy, turns, birdId?, chest?}], sys.busy(), sys.force(id, opts),
//      sys.flee(enemy). Bus: onEncounter(id, phase:'warn'|'spawn'|'defeated'|'fled', enemy).

import SaveManager from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import AudioManager from '../core/AudioManager.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import { BIRDS } from '../data/birds.js';
import { getEnemy } from '../data/enemies.js';
import { ENCOUNTERS, pickRandomEncounter } from '../data/encounters.js';
import { GROUND_Y, DEPTHS } from '../config/constants.js';
import { makeRng, hashString } from './util.js';

export default class EncountersSystem {
  static systemName = 'EncountersSystem';

  constructor(scene) {
    this.scene = scene;
    this.planned = [];
    this.live = [];
    this.defeated = [];
    this.objects = []; // cofres, iconos… (se destruyen en destroy)
  }

  persistent() {
    const m = this.scene.mode;
    return !this.scene.isTraining && (!m || m === 'campaign' || m === 'secret');
  }

  create(scene, level) {
    if (scene.isTraining) return;
    // misma semilla que los eventos (EventsSystem tiene prioridad menor: ya la ha fijado)
    this.rng = makeRng((scene.eventSeed >>> 0) ^ hashString('encounters'));
    for (const e of level.encounters || []) {
      if (!ENCOUNTERS[e.id]) {
        console.warn('[Encounters] encuentro desconocido:', e.id);
        continue;
      }
      const def = ENCOUNTERS[e.id];
      this.planned.push({ ...e, when: e.when || (def.trigger === 'structure' ? {} : { turn: 2 }), fired: false, random: false });
    }
    const isBoss = !!scene.boss || level.kind === 'boss' || !!level.boss;
    const pick = pickRandomEncounter(level, scene.worldId, this.rng, { mode: scene.mode, isBoss });
    if (pick) this.planned.push({ ...pick, fired: false });
  }

  /** ¿Hay un encuentro en marcha (avisado o con su enemigo vivo)? Nunca hay dos a la vez. */
  busy() {
    return this.live.some((x) => !x.done);
  }

  update() {
    const sc = this.scene;
    // encuentros cuyo enemigo ha desaparecido sin pasar por aquí (cayó fuera del mundo…): se cierran
    for (const x of this.live) if (!x.done && x.enemy && x.enemy.dead) this.close(x);
    if (sc.state !== 'AIM' || this.busy()) return;
    for (const p of this.planned) {
      if (p.fired) continue;
      const due = p.waiting || (p.when.turn != null && (sc.shotsFired || 0) >= p.when.turn - 1);
      if (!due) continue;
      p.fired = true;
      this.force(p.id, p.waiting ? { ...p, pos: p.pos || p.waiting.pos } : p);
      break; // uno cada vez
    }
  }

  onStructureDestroyed(tag, info) {
    for (const p of this.planned) {
      if (p.fired || p.waiting || p.when.structure !== tag) continue;
      const pos = p.pos || (info && info.x != null ? { x: info.x } : null);
      if (this.busy()) {
        p.waiting = { pos }; // espera a que termine el encuentro actual (update)
        continue;
      }
      p.fired = true;
      this.force(p.id, { ...p, pos });
    }
  }

  /** Lanza un encuentro ya. opts: {pos:{x,y}, telegraph:false, ...cambios de la definición}. null si ya hay uno. */
  force(id, opts = {}) {
    const base = ENCOUNTERS[id];
    const sc = this.scene;
    if (!base) {
      console.warn('[Encounters] encuentro desconocido:', id);
      return null;
    }
    if (this.busy() || sc.state === 'WIN' || sc.state === 'LOSE') return null;
    const { when, fired, random, pos, telegraph, waiting, ...over } = opts;
    void when;
    void fired;
    void waiting;
    const def = { ...base, ...over, id };
    const type = getEnemy(def.enemy);
    const r = type.radius || 30;
    const room = r + (def.chest ? 50 : 0); // hueco para el cofre
    const gy = GROUND_Y - r - 1;
    let spot;
    if (pos && pos.y != null) spot = { x: pos.x, y: pos.y };
    else if (pos) spot = this.freeSpotNear(pos.x, room) || { x: pos.x, y: gy };
    else spot = sc.api.findGroundSpot(room, { minX: 1000, maxX: 2150, rng: this.rng }) || { x: 980, y: gy };
    if (!(pos && pos.y != null)) spot.y = gy;
    const entry = { id, def, enemy: null, turns: 0, random: !!random, x: spot.x, y: spot.y, done: false, chest: null, icon: null };
    this.live.push(entry);
    const ms = telegraph === false ? 0 : 1500;
    const spawn = () => {
      if (!sc.sys.isActive() || sc.state === 'WIN' || sc.state === 'LOSE') {
        entry.done = true;
        return;
      }
      // el hueco pudo taparse durante el aviso (escombros): se busca otro al lado
      if (!(pos && pos.y != null)) {
        const again = this.freeSpotNear(spot.x, room);
        if (again) entry.x = spot.x = again.x;
      }
      const sky = def.entrance === 'sky';
      sc.api.spawnEnemy(
        { type: def.enemy, x: spot.x, y: spot.y, encounter: id, ...(def.enemyDef || {}) },
        {
          anim: sky ? 'sky' : 'pop',
          onCreated: (e) => {
            entry.enemy = e;
            e.encounterId = id;
            if (def.onlyBird) this.lockToBird(entry);
            if (def.chest) this.addChest(entry);
            if (sky) this.skyLanding(entry);
            sc.systems.call('onEncounter', id, 'spawn', e);
          },
        },
      );
      this.recordSeen(entry);
      EventBus.emit('encounter:seen', { id, levelId: sc.level.id });
    };
    if (ms > 0) {
      AudioManager.play('eb_encounter', { intensity: 0.7 });
      sc.api.banner(def.intro || `¡${def.name}!`, { ms, color: '#FFF59D', stroke: '#E65100', size: 54, y: 250 });
      sc.api.warnRing(spot.x, spot.y, r + 26, { ms, color: 0xffc93c });
      if (def.entrance === 'sky') sc.api.warnArrow(spot.x, spot.y - 420, spot.x, spot.y - r - 20, { ms, color: 0xffc93c });
      sc.systems.call('onEncounter', id, 'warn', null);
      sc.time.delayedCall(ms, spawn);
    } else spawn();
    return entry;
  }

  /** Hueco libre en el suelo lo más cerca posible de x (o null) */
  freeSpotNear(x, r, range = 280) {
    const api = this.scene.api;
    for (let d = 0; d <= range; d += 40) {
      for (const sx of d ? [x + d, x - d] : [x]) {
        if (sx < 820 || sx > 2300) continue;
        const s = api.findGroundSpot(r, { minX: sx, maxX: sx });
        if (s) return s;
      }
    }
    return null;
  }

  /** Guarda "visto" y da el premio de DESCUBRIMIENTO la primera vez (se guarda al momento) */
  recordSeen(entry) {
    const sc = this.scene;
    const { id, def } = entry;
    if (!this.persistent()) return;
    let isNew = false;
    const coins = (def.discover && def.discover.coins) || 0;
    SaveManager.update((s) => {
      const rec = s.exploration.encounters[id] || (s.exploration.encounters[id] = { seen: 0, defeated: 0 });
      isNew = !rec.seen;
      rec.seen = (rec.seen || 0) + 1;
      rec.t = Date.now();
      if (isNew && coins) s.player.coins = (s.player.coins || 0) + coins;
    });
    entry.isNew = isNew;
    if (!isNew) return;
    if (coins) EventBus.emit('coins:changed', { coins: SaveManager.get().player.coins, delta: coins, source: 'encounter' });
    sc.api.toast(`¡Encuentro nuevo: ${def.name}!${coins ? ` +${coins} monedas` : ''}`, { color: 0xffb300, icon: 'icon_coin', duration: 2200, y: 330 });
    AudioManager.play('v3_discover', { intensity: 0.6 });
  }

  /** El ogro cae del cielo: al aterrizar, pisotón que sacude y daña un poco lo que tiene cerca */
  skyLanding(entry) {
    const sc = this.scene;
    const e = entry.enemy;
    sc.time.delayedCall(430, () => {
      if (!sc.sys.isActive() || e.dead) return;
      sc.api.shake(320, 0.012);
      AudioManager.play('enemy_stomp');
      sc.api.burst('dust', e.x, e.y + e.radius, 22, 0xd7ccc8);
      if (e.anims) e.anims.pulse(sc, e.x, e.y + e.radius * 0.8, 220, 0xffcc80, 520);
      for (const b of sc.api.blocksInRadius(e.x, e.y, 220)) sc.api.damage(b, 18, { type: 'enemy', id: 'ogre' });
      if (sc.destruction) sc.destruction.wakeAll();
    });
  }

  // ---- cofre del guardián ------------------------------------------------------
  addChest(entry) {
    const sc = this.scene;
    const e = entry.enemy;
    const key = entry.def.chest === 'gold' ? 'obj_chest_gold' : 'obj_chest_wood';
    PlaceholderFactory.ensure(sc, key);
    PlaceholderFactory.ensure(sc, 'obj_chest_open');
    const x = e.x + e.radius + 44;
    const img = sc.add.image(x, GROUND_Y + 2, key).setOrigin(0.5, 1).setDepth(DEPTHS.enemies - 1);
    const k = 76 / (img.width || 256);
    img.setScale(0.01);
    sc.tweens.add({ targets: img, scaleX: k, scaleY: k, duration: 380, ease: 'Back.easeOut' });
    entry.chest = { img, k, x, open: false };
    this.objects.push(img);
  }

  openChest(entry) {
    const sc = this.scene;
    const c = entry.chest;
    if (!c || c.open || !c.img.scene) return;
    c.open = true;
    const img = c.img;
    const y = img.y - img.displayHeight / 2;
    // tiembla, salta y se abre
    sc.tweens.add({
      targets: img,
      angle: { from: -6, to: 6 },
      duration: 70,
      yoyo: true,
      repeat: 4,
      onComplete: () => {
        if (!img.scene) return;
        img.setAngle(0).setTexture('obj_chest_open');
        const k2 = 84 / (img.width || 256);
        img.setScale(k2 * 1.3, k2 * 0.7);
        sc.tweens.add({ targets: img, scaleX: k2, scaleY: k2, duration: 360, ease: 'Back.easeOut' });
        AudioManager.play('v3_unlock');
        AudioManager.play('eb_chest_open');
        sc.api.burst('star', c.x, y - 10, 16, 0xffd54f);
        sc.api.burst('spark', c.x, y - 10, 12, 0xfff59d);
        sc.api.floatText(c.x, y - 70, '¡Cofre abierto!', { color: '#FFF59D', size: 32 });
        const glow = sc.add.image(c.x, y, 'fx_flash').setDepth(DEPTHS.enemies - 2).setBlendMode('ADD').setTint(0xffe082).setScale(0.4).setAlpha(0.9);
        this.objects.push(glow);
        sc.tweens.add({ targets: glow, scale: 1.6, alpha: 0, duration: 700, onComplete: () => glow.destroy() });
      },
    });
  }

  // ---- regla "solo lo vence un pájaro concreto" ----------------------------------
  lockToBird(entry) {
    const sc = this.scene;
    const waiting = (sc.waitingBirds || []).map((b) => b.id);
    let birdId = entry.def.onlyBird;
    let gift = false;
    if (birdId === 'level') {
      // uno que el jugador todavía tenga en la cola (si puede ser, uno que no sea el siguiente)
      const pool = waiting.length > 1 ? waiting.slice(1) : waiting;
      if (pool.length) birdId = pool[Math.floor(this.rng() * pool.length)];
      else {
        const ids = [...new Set(sc.level.birds || [])];
        birdId = ids.length ? ids[Math.floor(this.rng() * ids.length)] : 'red';
        gift = true;
      }
    } else if (!waiting.includes(birdId)) gift = true;
    const bird = BIRDS.find((b) => b.id === birdId) || BIRDS[0];
    birdId = bird.id;
    entry.birdId = birdId;
    entry.birdName = bird.name;
    const e = entry.enemy;
    e.runeBirdId = birdId;
    if (gift) sc.api.addBirds([birdId], { toast: `¡${bird.name} llega para ayudarte!` });
    // dibujo del pájaro que hace falta, flotando sobre el enemigo
    PlaceholderFactory.ensure(sc, bird.texture);
    const plate = sc.add.circle(e.x, e.y, 30, 0xffffff, 0.92).setStrokeStyle(4, 0x4fc3f7).setDepth(DEPTHS.enemies + 3);
    const icon = sc.add.image(e.x, e.y, bird.texture).setDepth(DEPTHS.enemies + 4);
    icon.setScale(46 / Math.max(icon.width, icon.height, 1));
    const dy = -e.radius - 52;
    e.attach(plate, { dy, follow: 'body' });
    e.attach(icon, { dy, follow: 'body' });
    entry.icon = icon;
    sc.tweens.add({ targets: [plate, icon], scale: '*=1.12', duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', onUpdate: (tw) => !icon.scene && tw.stop() });
    const prev = e.takeDamage.bind(e);
    let told = 0;
    e.takeDamage = (amount, source, point) => {
      const ok = source && source.birdId === birdId;
      if (ok) return prev(amount, source, point);
      if (source && source.type === 'bird') {
        e.bark(`¡Solo ${entry.birdName}!`, '#FFE082');
        if (!told++) sc.api.toast(`Este candado solo lo abre ${entry.birdName}`, { color: 0x5c6bc0, duration: 1800, y: 330 });
      }
      return false;
    };
    sc.api.hint(`A este gólem solo lo vence ${entry.birdName}: mira el dibujo que flota sobre él.`, { color: 0x5c6bc0 });
  }

  entryOf(enemy) {
    return this.live.find((x) => x.enemy === enemy && !x.done) || null;
  }

  // ---- final del encuentro -----------------------------------------------------
  onEnemyKilled(enemy) {
    const entry = this.entryOf(enemy);
    if (entry) this.onDefeated(entry);
    // si solo quedan encuentros opcionales, se marchan (la partida se gana)
    this.checkLeftovers();
  }

  /** Cierra un encuentro sin premio (el enemigo ya no está) */
  close(entry) {
    entry.done = true;
    if (entry.chest && !entry.chest.open) this.dropChest(entry);
  }

  dropChest(entry) {
    const img = entry.chest && entry.chest.img;
    if (img && img.scene) this.scene.tweens.add({ targets: img, alpha: 0, y: img.y - 30, duration: 300, onComplete: () => img.destroy() });
  }

  onDefeated(entry) {
    const sc = this.scene;
    entry.done = true;
    const { id, def } = entry;
    const rw = def.reward || {};
    const e = entry.enemy;
    let first = false;
    let gems = rw.gems || 0;
    let bonusCoins = 0;
    if (this.persistent()) {
      SaveManager.update((s) => {
        const rec = s.exploration.encounters[id] || (s.exploration.encounters[id] = { seen: 1, defeated: 0 });
        first = !rec.defeated;
        rec.defeated = (rec.defeated || 0) + 1;
        rec.t = Date.now();
        if (first && def.first) {
          gems += def.first.gems || 0;
          bonusCoins = def.first.coins || 0;
        }
        if (gems) s.player.gems = (s.player.gems || 0) + gems;
      });
    } else gems = 0;
    const coins = (rw.coins || 0) + bonusCoins;
    if (coins) {
      sc.api.addLevelCoins(coins, e.x, e.y - e.radius - 30);
      sc.api.burst('star', e.x, e.y, 12, 0xffc93c);
    }
    if (gems) {
      EventBus.emit('gems:changed', { gems: SaveManager.get().player.gems, delta: gems });
      sc.api.floatText(e.x, e.y - e.radius - 70, `+${gems} ${gems === 1 ? 'gema' : 'gemas'}`, { color: '#D1B3FF', size: 34 });
    }
    if (entry.chest) this.openChest(entry);
    this.defeated.push(id);
    AudioManager.play('eb_encounter_win', { intensity: 0.7 });
    sc.api.banner(first ? `¡${def.name} vencido!\n¡Primera vez!` : `¡${def.name} vencido!`, { color: '#FFF59D', stroke: '#1B5E20', size: 50, ms: 1500, y: 300 });
    sc.systems.call('onEncounter', id, 'defeated', e);
    EventBus.emit('encounter:defeated', { id, levelId: sc.level.id, reward: { ...rw, coins, gems, first } });
  }

  /** El encuentro se marcha (sin premio ni castigo) */
  flee(enemy) {
    const entry = this.entryOf(enemy);
    if (!entry) return false;
    entry.done = true;
    const sc = this.scene;
    enemy.bark(entry.def.fleeText || '¡Me voy!', '#FFE082', 0);
    sc.api.burst('dust', enemy.x, enemy.y, 10, 0xffe082);
    AudioManager.play('eb_flee', { minGap: 0.1 });
    if (entry.chest && !entry.chest.open) this.dropChest(entry);
    sc.systems.call('onEncounter', entry.id, 'fled', enemy);
    sc.api.removeEnemy(enemy, { fade: 300 });
    return true;
  }

  /** Enemigos de encuentro OPCIONALES vivos */
  optionalAlive() {
    return this.live.filter((x) => !x.done && x.enemy && !x.enemy.dead && x.def.optional !== false);
  }

  /** Si todos los enemigos que quedan son encuentros opcionales, huyen. Devuelve cuántos. */
  checkLeftovers() {
    const sc = this.scene;
    const opt = this.optionalAlive();
    if (!opt.length) return 0;
    const others = sc.enemies.filter((e) => !e.dead && !opt.some((x) => x.enemy === e));
    if (others.length) return 0;
    opt.forEach((x) => this.flee(x.enemy));
    return opt.length;
  }

  onTurnResolved() {
    const sc = this.scene;
    let fled = 0;
    for (const x of this.live) {
      if (x.done || !x.enemy || x.enemy.dead) continue;
      x.turns++;
      if (x.def.optional === false) continue;
      const left = x.def.fleeAfterTurns ? x.def.fleeAfterTurns - x.turns : Infinity;
      if (left <= 0) fled += this.flee(x.enemy) ? 1 : 0;
      else if (x.birdId && !(sc.waitingBirds || []).some((b) => b.id === x.birdId)) fled += this.flee(x.enemy) ? 1 : 0; // ya no queda su pájaro
      else if (left === 1) x.enemy.bark('¡Última oportunidad!', '#FFE082', 0, 30);
    }
    fled += this.checkLeftovers();
    // sin pájaros: los opcionales no deben provocar una derrota
    if (!sc.waitingBirds.length) for (const x of this.optionalAlive()) fled += this.flee(x.enemy) ? 1 : 0;
    return fled ? { waitMs: 650 } : null;
  }

  onWin(result) {
    if (!result || !this.defeated.length) return;
    if (!Array.isArray(result.rewards)) result.rewards = [];
    for (const id of this.defeated) result.rewards.push({ type: 'encounter', id });
  }

  destroy() {
    for (const o of this.objects) if (o && o.scene) o.destroy();
    this.objects = [];
    this.live = [];
    this.planned = [];
  }
}
