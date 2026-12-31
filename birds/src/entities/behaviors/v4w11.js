// Comportamientos de los enemigos del MUNDO 11 «La Dimensión del Caos» (4.0). Dueño: agente `world11`.
// Formato y ganchos: entities/behaviors/index.js (spawn, update, onDamage, onHit, onDeath, destroy + ganchos del bus).
// `this` = instancia: this.enemy, this.scene, this.api (scene.api), this.cfg (parámetros), this.anims.
//
// Ids (configurables con {id, ...cfg} en el tipo o en la entrada del nivel):
//   w11Dup          se DUPLICA al primer golpe que aguanta o, avisando, al terminar el turno `after`     cfg {after=3}
//   w11Specter      flota; forma de FUEGO (golpes ×0,25) o de HIELO (×1,3); cada golpe lo cambia de forma;
//                   racha de 2 aciertos o pájaro de hielo → hielo                                         cfg {fire=0.25, ice=1.3, start='fire'}
//   w11PortalGuard  su portal se traga al primer pájaro de cada turno que llega de frente y lo suelta por
//                   el portal de salida                                                                   cfg {exit:{x, y}, dir:'down'|'keep'}
//   w11Grav         gravedad del revés: vive en el techo; sin techo se cae al cielo; cada `every` turnos
//                   cambia de gravedad (la flecha avisa)                                                  cfg {every=2, up=true}
//   w11Clone        clon con reflejos (uno en cada `spots`); un acierto a la primera señala al auténtico;
//                   cada `shuffle` turnos cambia de sitio con un reflejo                                  cfg {spots:[[x, base]…], shuffle=2}
//   w11Destroyer    acorta la línea de puntería (scene.aimDotLimit) mientras viva; un acierto a la primera
//                   la devuelve entera ese turno; al caer implosiona                                      cfg {limit=0.45, radius=190, damage=55}
//
// Reglas (8-9 años): todo se avisa, ningún enemigo elimina pájaros ni hace perder la partida, y cada uno tiene al
// menos dos formas de vencerlo (una de ellas, acertar las multiplicaciones).

import AudioManager from '../../core/AudioManager.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import { DEPTHS, GROUND_Y } from '../../config/constants.js';
import { helpers } from './general.js';
import { addTrajMod, teleportBird } from '../../systems/mechanics/v4w11.js';

const M = () => Phaser.Physics.Matter.Matter;
const { turnAction } = helpers;
const sfx = (name, opts) => AudioManager.play(name, opts);
const alive = (o) => o && o.scene;
const kill = (o) => {
  if (alive(o)) o.destroy();
};
function img(scene, key, x, y, depth = DEPTHS.enemies - 0.5) {
  PlaceholderFactory.ensure(scene, key);
  return scene.add.image(x, y, key).setDepth(depth);
}
/**
 * Pista de un enemigo: una por tipo y partida (aunque haya varios iguales), como mucho dos veces por sesión (en el
 * nivel que lo presenta y en el siguiente) y siempre DESPUÉS de las pistas de las mecánicas del nivel.
 */
const HINT_SHOWN = {};
const hintOnce = (beh, key, text) => {
  const s = beh.scene;
  if (!s.__w11hints || s.__w11hints.sys !== s.systems) s.__w11hints = { sys: s.systems, seen: {} };
  if (s.__w11hints.seen[key]) return;
  s.__w11hints.seen[key] = true;
  if ((HINT_SHOWN[key] || 0) >= 2 && !beh.cfg.hint) return;
  HINT_SHOWN[key] = (HINT_SHOWN[key] || 0) + 1;
  beh.api.after(60, () => beh.api.hint(beh.cfg.hint || text));
};
const fit = (im, size) => im.setScale(size / Math.max(im.width, im.height));

export default {
  // ===================================================================== DUPLICADOR DIMENSIONAL
  w11Dup: {
    spawn() {
      const e = this.enemy;
      this.copy = !!(this.cfg.copy || e.def.isCopy);
      this.done = this.copy;
      this.turns = 0;
      this.pending = false;
      if (!this.copy) hintOnce(this, 'dup', '¡Duplicador dimensional! Si aguanta un golpe, se parte en DOS. Dale fuerte y directo… o prepárate para dos');
    },
    update(t) {
      const e = this.enemy;
      // reposo: se estira hacia los lados como si fuera a partirse (más cuanto más cerca está de duplicarse)
      if (!e.isMoving && e.body.speed < 0.4) {
        const k = this.done ? 0.02 : 0.045 + (this.turns >= (this.cfg.after ?? 3) - 1 ? 0.05 : 0);
        e.scaleMul.x = 1 + Math.sin(t * 0.006 + e.breathPhase) * k;
      }
    },
    /** Sitio libre junto a él (misma plataforma) o en el suelo */
    spot() {
      const e = this.enemy;
      const r = e.radius;
      const sup = e.findSupport();
      for (const dx of [2 * r + 10, -(2 * r + 10), 3 * r + 24, -(3 * r + 24)]) {
        const x = e.x + dx;
        if (x < 1130 || x > 2230) continue;
        if (sup && sup.minX != null && (x < sup.minX + 6 || x > sup.maxX - 6)) continue;
        if (e.isSpotFree(x, e.y - 2, r)) return { x, y: e.y - 2 };
      }
      return this.api.findGroundSpot(r, { minX: Math.max(1150, e.x - 260), maxX: Math.min(2200, e.x + 260) });
    },
    split() {
      const e = this.enemy;
      if (this.done || e.dead) return false;
      const p = this.spot();
      this.done = true;
      this.pending = false;
      if (!p) {
        e.bark('¡No quepo dos veces!', '#E1BEE7', 0, 26);
        return false;
      }
      sfx('w11_dup');
      e.bark('¡Ahora somos dos!', '#FF9CF0', 0, 28);
      this.api.burst('spark', e.x, e.y, 14, 0xff7ad9);
      this.api.burst('spark', p.x, p.y, 14, 0x6bd6ff);
      this.anims.shake(e, 300, 5);
      e.scaleMul.x = 1;
      const hp = Math.max(8, Math.round(e.hp));
      this.api.spawnEnemy(
        { type: 'dimdup', x: p.x, y: p.y, hp, isCopy: true, behavior: { id: 'w11Dup', copy: true }, data: { points: Math.round(e.data.points * 0.4), name: 'Doble dimensional' } },
        {
          anim: 'portal',
          onCreated: (c) => {
            c.variantTint = 0x9fe8ff;
            if (alive(c.sprite)) c.sprite.setTint(0x9fe8ff).setFlipX(true);
            this.twin = c;
          },
        },
      );
      return true;
    },
    onDamage(amount, source) {
      const e = this.enemy;
      if (amount > 3) sfx('w11_dup_hit', { minGap: 0.2 });
      if (!this.done && !this.pending && amount >= 3 && amount < e.hp && !(this.scene.destruction && this.scene.destruction.inGrace())) {
        this.pending = true;
        this.api.after(260, () => !e.dead && this.split());
      }
      return amount;
    },
    onTurnResolved() {
      const e = this.enemy;
      if (this.done || e.dead || e.frozen || e.stunned) return null;
      this.turns++;
      const after = this.cfg.after ?? 3;
      if (this.turns === after - 1) e.bark('¡Me voy a duplicar!', '#FF9CF0', 0, 26);
      if (this.turns < after) return null;
      return turnAction(this, () => this.split(), 1100);
    },
    onDeath() {
      const e = this.enemy;
      this.api.burst('spark', e.x, e.y, 10, this.copy ? 0x6bd6ff : 0xff7ad9);
      sfx('w11_dup_down');
    },
    qa() {
      return { copy: this.copy, done: this.done, turns: this.turns, twin: !!(this.twin && !this.twin.dead) };
    },
  },

  // ===================================================================== ESPECTRO CAMBIANTE
  w11Specter: {
    spawn() {
      const e = this.enemy;
      this.home = { x: e.x, y: e.y };
      this.form = this.cfg.start === 'ice' ? 'ice' : 'fire';
      this.lastHit = -1e9;
      this.hitMult = 1;
      this.icon = { fire: fit(img(this.scene, 'fx_flame', e.x, e.y, DEPTHS.enemies + 0.3), 40), ice: fit(img(this.scene, 'fx4_ice', e.x, e.y, DEPTHS.enemies + 0.3), 40) };
      for (const k of ['fire', 'ice']) e.attach(this.icon[k], { dx: 0, dy: -e.radius * 1.75, follow: 'sprite' });
      this.paint(true);
      hintOnce(this, 'specter', '¡Espectro cambiante! Con la llama encima casi no le duelen los golpes… pero cada golpe lo cambia a HIELO. ¡Entonces dale otra vez!');
    },
    paint(silent = false) {
      const e = this.enemy;
      const fire = this.form === 'fire';
      e.variantTint = fire ? 0xffc79a : 0xa8e4ff;
      if (alive(e.sprite) && !e.dead) e.sprite.setTint(e.variantTint);
      if (alive(this.icon.fire)) this.icon.fire.setVisible(fire);
      if (alive(this.icon.ice)) this.icon.ice.setVisible(!fire);
      if (silent) return;
      this.api.burst('spark', e.x, e.y, 10, fire ? 0xff9800 : 0x80d8ff);
      sfx(fire ? 'w11_specter_fire' : 'w11_specter_ice', { minGap: 0.15 });
    },
    setForm(form, text = null) {
      if (this.form === form || this.enemy.dead) return false;
      this.form = form;
      this.changes = (this.changes || 0) + 1;
      this.paint();
      if (text) this.enemy.bark(text, form === 'fire' ? '#FFCC80' : '#B3E5FC', 0, 26);
      return true;
    },
    update(t) {
      const e = this.enemy;
      if (e.dead || e.frozen) return;
      // flota en su sitio (un fantasma no se deja empujar) con un vaivén suave
      const y = this.home.y + Math.sin(t * 0.0022 + e.breathPhase) * 7;
      M().Body.setPosition(e.body, { x: this.home.x + Math.sin(t * 0.0013 + e.breathPhase) * 4, y });
      M().Body.setVelocity(e.body, { x: 0, y: 0 });
      const ic = this.icon[this.form];
      if (alive(ic)) ic.setScale((40 / Math.max(ic.width, ic.height)) * (1 + 0.12 * Math.sin(t * 0.01)));
    },
    onHit(other) {
      // el pájaro de hielo lo enfría ANTES de que cuente el golpe
      if (other && other.kind === 'bird' && other.id === 'ice') this.setForm('ice', '¡Brrr!');
    },
    onDamage(amount, source) {
      if (amount < 3) return amount;
      if (source && source.type === 'explosion') return amount; // las explosiones no entienden de formas
      if (source && source.type === 'math') return amount;
      const now = this.api.time;
      // todos los contactos de un mismo choque (300 ms) cuentan como UN golpe, con la forma que tenía al empezar
      if (now - this.lastHit > 300) {
        this.lastHit = now;
        const fire = this.form === 'fire';
        this.hitMult = fire ? this.cfg.fire ?? 0.25 : this.cfg.ice ?? 1.3;
        this.api.after(310, () => !this.enemy.dead && this.setForm(fire ? 'ice' : 'fire', fire ? '¡Ay, qué frío!' : '¡Otra vez fuego!'));
        if (fire) this.api.floatText(this.enemy.x, this.enemy.y - this.enemy.radius - 54, '¡El fuego lo protege!', { color: '#FFCC80', size: 26 });
      }
      return amount * this.hitMult;
    },
    onAnswer({ correct, streak }) {
      if (correct && streak >= 2 && this.form === 'fire') this.setForm('ice', '¡Racha! ¡Me congelo!');
    },
    onDeath() {
      const e = this.enemy;
      this.api.burst('spark', e.x, e.y, 10, 0xff9800);
      this.api.burst('spark', e.x, e.y, 10, 0x80d8ff);
      sfx('w11_specter_down');
    },
    qa() {
      return { form: this.form, changes: this.changes || 0 };
    },
    destroy() {
      if (this.icon) {
        kill(this.icon.fire);
        kill(this.icon.ice);
      }
    },
  },

  // ===================================================================== GUARDIÁN DE PORTALES
  w11PortalGuard: {
    spawn() {
      const e = this.enemy;
      const s = this.scene;
      const ex = this.cfg.exit || { x: Math.max(1150, e.x - 330), y: Math.max(200, e.y - 280) };
      this.exit = { x: ex.x, y: ex.y };
      this.ready = true;
      this.used = 0;
      this.exitImg = img(s, 'obj_portal_magenta', ex.x, ex.y, DEPTHS.blocks - 0.5);
      this.exitK = 84 / Math.max(this.exitImg.width, this.exitImg.height);
      this.exitImg.setScale(this.exitK);
      this.glow = img(s, 'fx_flash', e.x, e.y, DEPTHS.enemies + 0.2).setBlendMode('ADD').setTint(0xff5ae0).setAlpha(0.5);
      this.g = s.add.graphics().setDepth(DEPTHS.blocks - 0.6);
      let seen = false;
      this.offTraj = addTrajMod(s, (st, g, i) => {
        if (i === 1) seen = false;
        if (seen || e.dead || !this.catches(st.x, st.y, st.vx, 20)) return;
        seen = true;
        const v = this.outVel(st.vx, st.vy);
        st.x = this.exit.x;
        st.y = this.exit.y;
        st.vx = v.x;
        st.vy = v.y;
      });
      // se comprueba en CADA PASO de física (no por fotograma): a pocos FPS un pájaro rápido no se cuela
      this.stepHandler = () => {
        if (!this.ready || e.dead) return;
        for (const b of s.flyingBirds || []) this.tryCatch(b);
      };
      s.matter.world.on('beforeupdate', this.stepHandler);
      hintOnce(this, 'pguard', '¡Guardián de portales! El primer pájaro que le llega de frente entra por su portal y sale por el portal morado. ¡Mira por dónde sale la línea de puntos!');
    },
    ring() {
      const e = this.enemy;
      return { x: e.x - e.radius * 0.95, y: e.y - e.radius * 0.1, r: e.radius * 1.1 };
    },
    /** ¿Se traga su portal algo que está en (x, y) y viaja hacia la derecha? */
    catches(x, y, vx, br = 20) {
      const e = this.enemy;
      if (!this.ready || e.dead || e.frozen || vx < 1 || x > e.x) return false;
      const c = this.ring();
      return Math.hypot(x - c.x, y - c.y) < c.r + br;
    },
    outVel(vx, vy) {
      const sp = Math.hypot(vx, vy);
      if (this.cfg.dir === 'keep') return { x: vx, y: vy };
      return { x: 0, y: Math.max(9, sp * 0.8) }; // 'down': cae recto desde el portal de salida
    },
    onAimStart() {
      if (!this.ready) sfx('w11_portal_ready', { minGap: 0.3 });
      this.ready = true;
    },
    tryCatch(bird) {
      if (!bird || bird.state !== 'flying' || !bird.body) return;
      const v = bird.body.velocity;
      if (!this.catches(bird.body.position.x, bird.body.position.y, v.x, bird.radius || 20)) return;
      const e = this.enemy;
      this.ready = false;
      this.used++;
      const c = this.ring();
      this.api.burst('spark', c.x, c.y, 12, 0x80d8ff);
      teleportBird(this.scene, bird, this.exit.x, this.exit.y, this.outVel(v.x, v.y));
      this.api.burst('spark', this.exit.x, this.exit.y, 14, 0xff5ae0);
      sfx('w11_portal', { minGap: 0.08 });
      this.anims.lunge(e, -1, 12, 140);
      e.bark('¡Por aquí no pasas!', '#FF9CF0', 0, 26);
      this.api.floatText(this.exit.x, this.exit.y - 60, '¡Sale por aquí!', { color: '#FFB3F0', size: 28 });
    },
    update(t) {
      const e = this.enemy;
      const c = this.ring();
      if (alive(this.glow)) this.glow.setPosition(c.x, c.y).setScale((c.r * 2.2) / 128).setAlpha(this.ready && !e.dead ? 0.35 + 0.2 * Math.sin(t * 0.008) : 0.05);
      if (alive(this.exitImg)) {
        this.exitImg.setScale(this.exitK * (1 + 0.07 * Math.sin(t * 0.005))).setAlpha(this.ready ? 1 : 0.4);
        this.exitImg.rotation = Math.sin(t * 0.0017) * 0.14;
      }
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      if (!this.ready || e.dead) return;
      // hilo de puntos entre su portal y el de salida
      const n = 14;
      const off = (t * 0.0006) % (1 / n);
      g.fillStyle(0xff9cf0, 0.5);
      for (let i = 0; i < n; i++) {
        const k = i / n + off;
        g.fillCircle(c.x + (this.exit.x - c.x) * k, c.y + (this.exit.y - c.y) * k, 3);
      }
    },
    onDamage(amount) {
      if (amount > 3) sfx('w11_guard_hit', { minGap: 0.2 });
      return amount;
    },
    onDeath() {
      const e = this.enemy;
      sfx('w11_guard_down');
      this.api.burst('spark', e.x - e.radius, e.y, 14, 0x80d8ff);
      if (alive(this.exitImg)) {
        const im = this.exitImg;
        this.exitImg = null;
        this.scene.tweens.add({ targets: im, scale: 0, alpha: 0, duration: 350, onComplete: () => im.destroy() });
      }
      kill(this.g);
      kill(this.glow);
    },
    qa() {
      return { ready: this.ready, used: this.used, exit: this.exit, ring: this.ring() };
    },
    destroy() {
      if (this.offTraj) this.offTraj();
      try {
        this.scene.matter.world.off('beforeupdate', this.stepHandler);
      } catch (err) {
        /* escena cerrada */
      }
      if (this.exitImg && this.scene && this.scene.tweens) this.scene.tweens.killTweensOf(this.exitImg);
      kill(this.exitImg);
      kill(this.g);
      kill(this.glow);
    },
  },

  // ===================================================================== GREMLIN DE GRAVEDAD
  w11Grav: {
    spawn() {
      const e = this.enemy;
      const s = this.scene;
      this.dir = this.cfg.up === false ? 1 : -1; // −1 = cae hacia el techo
      this.turns = 0;
      this.guardUntil = 0;
      this.gone = false;
      e.body.ignoreGravity = true;
      this.arrow = img(s, 'fx_arrow_up', e.x, e.y, DEPTHS.enemies + 0.3).setVisible(false).setTint(0xff9cf0);
      this.arrowK = 54 / this.arrow.height;
      this.arrow.setScale(this.arrowK);
      this.stepHandler = () => {
        const b = e.body;
        if (e.dead || !b || b.isStatic || b.isSleeping || e.frozen) return;
        const grav = s.matter.world.engine.gravity;
        b.force.y += b.mass * (grav.scale ?? 0.001) * grav.y * this.dir;
      };
      s.matter.world.on('beforeupdate', this.stepHandler);
      this.face();
      hintOnce(this, 'grav', '¡Gremlin de gravedad! Vive pegado al techo. Si le quitas el techo… ¡se cae hacia arriba, al cielo! Cada dos turnos cambia de gravedad: la flecha avisa');
    },
    face() {
      const e = this.enemy;
      if (alive(e.sprite)) e.sprite.setFlipY(this.dir === 1); // el dibujo ya está boca abajo: en el suelo se le da la vuelta
    },
    /** ¿Tiene un techo encima donde volver a pegarse? */
    hasCeiling() {
      const e = this.enemy;
      return this.api.blocks().some((b) => b.body.collisionFilter.mask !== 0 && !b.def.sensor && Math.abs(b.x - e.x) < b.w / 2 + e.radius * 0.4 && b.y < e.y - e.radius);
    },
    willFlip() {
      const every = this.cfg.every ?? 2;
      if (every <= 0) return false;
      if ((this.turns + 1) % every) return false;
      return this.dir === -1 || this.hasCeiling();
    },
    flip() {
      const e = this.enemy;
      if (e.dead) return;
      this.dir = -this.dir;
      this.flips = (this.flips || 0) + 1;
      this.guardUntil = this.api.time + 2600;
      e.softLandUntil = this.api.time + 2600;
      M().Sleeping.set(e.body, false);
      if (this.scene.destruction) this.scene.destruction.wakeAll();
      this.face();
      sfx('w11_grav_flip');
      e.bark(this.dir === 1 ? '¡Ahora abajo es abajo!' : '¡Arriba, que es abajo!', '#FF9CF0', 0, 26);
      this.api.burst('spark', e.x, e.y, 10, 0xff7ad9);
    },
    update(t) {
      const e = this.enemy;
      if (e.dead) return;
      // sin techo: se cae hacia arriba (o lo sacan del mundo) → vencido
      if (!this.gone && (e.y < -70 || e.x < -80 || e.x > 2500)) {
        this.gone = true;
        this.api.floatText(Phaser.Math.Clamp(e.x, 200, 2300), 90, '¡Se ha caído hacia arriba!', { color: '#FF9CF0', size: 34 });
        sfx('w11_grav_away');
        if (this.scene.destruction) this.scene.destruction.killEnemy(e);
        return;
      }
      if (!e.isMoving && e.body.speed < 0.4) e.sprite.rotation = Math.sin(t * 0.004 + e.breathPhase) * 0.07; // se balancea colgado
      const a = this.arrow;
      if (alive(a)) {
        const warn = this.willFlip() && !e.frozen;
        a.setVisible(warn);
        if (warn) {
          const to = -this.dir; // hacia dónde irá
          a.setPosition(e.x, e.y + to * (e.radius + 40 + 6 * Math.sin(t * 0.01)));
          a.setFlipY(to === 1).setAlpha(0.55 + 0.4 * Math.sin(t * 0.012));
        }
      }
    },
    onTurnResolved() {
      const e = this.enemy;
      if (e.dead || e.frozen || e.stunned) return null;
      const go = this.willFlip();
      this.turns++;
      if (!go) return null;
      return turnAction(this, () => this.flip(), 1300);
    },
    onDamage(amount, source) {
      // su propio aterrizaje al cambiar de gravedad no le hace daño
      if (source && source.type === 'impact' && this.api.time < this.guardUntil) return 0;
      if (amount > 3) sfx('w11_grav_hit', { minGap: 0.2 });
      return amount;
    },
    onDeath() {
      sfx('w11_grav_down');
    },
    qa() {
      return { dir: this.dir, turns: this.turns, flips: this.flips || 0, ceiling: this.hasCeiling(), gone: this.gone };
    },
    destroy() {
      try {
        this.scene.matter.world.off('beforeupdate', this.stepHandler);
      } catch (err) {
        /* escena cerrada */
      }
      kill(this.arrow);
    },
  },

  // ===================================================================== CLON PERFECTO
  w11Clone: {
    spawn() {
      const e = this.enemy;
      this.illusion = !!e.def.isIllusion;
      this.fakes = [];
      this.turns = 0;
      this.missed = false;
      this.flickerAt = 1500 + Math.random() * 2500;
      if (this.illusion) return;
      this.star = fit(img(this.scene, 'fx_star2', e.x, e.y, DEPTHS.enemies + 0.4), 46).setVisible(false);
      e.attach(this.star, { dx: 0, dy: -e.radius * 1.9, follow: 'sprite' });
      const spots = this.cfg.spots || [];
      this.api.after(60, () => {
        if (e.dead) return;
        for (const sp of spots) {
          const [x, base] = Array.isArray(sp) ? sp : [sp.x, sp.base ?? GROUND_Y];
          this.api.spawnEnemy(
            { type: 'clone', x, y: base - e.radius - 1, hp: 1, isIllusion: true, behavior: { id: 'w11Clone' }, data: { points: 400, name: 'Reflejo del clon' } },
            { anim: null, onCreated: (f) => this.fakes.push(f) },
          );
        }
      });
      hintOnce(this, 'clone', '¡Clon perfecto! Solo uno es el de verdad: los reflejos parpadean. Si aciertas a la primera, una estrella señala al auténtico');
    },
    liveFakes() {
      return this.fakes.filter((f) => f && !f.dead);
    },
    update(t) {
      const e = this.enemy;
      if (e.dead) return;
      if (this.illusion) {
        // pista: los reflejos tiemblan un poco y, de vez en cuando, parpadean
        let a = 0.9 + 0.07 * Math.sin(t * 0.006 + e.breathPhase);
        if (t > this.flickerAt) {
          a = 0.4;
          if (t > this.flickerAt + 150) this.flickerAt = t + 2200 + Math.random() * 2200;
        }
        e.visualAlpha = a;
        return;
      }
      if (alive(this.star) && this.star.visible) {
        this.star.rotation = Math.sin(t * 0.005) * 0.3;
        this.star.setScale((46 / Math.max(this.star.width, this.star.height)) * (1 + 0.15 * Math.sin(t * 0.012)));
      }
    },
    onAnswer({ correct }) {
      if (this.illusion || this.enemy.dead) return;
      if (!correct) {
        this.missed = true;
        return;
      }
      if (this.missed || !this.liveFakes().length) return;
      this.revealed = true;
      this.reveals = (this.reveals || 0) + 1;
      if (alive(this.star)) this.star.setVisible(true);
      sfx('w11_clone_reveal', { minGap: 0.3 });
      this.enemy.bark('¡Me han pillado!', '#FFF59D', 0, 26);
    },
    onDamage(amount) {
      if (this.illusion) return amount >= 2 ? Math.max(amount, 5) : 0;
      if (amount > 3) sfx('w11_clone_hit', { minGap: 0.2 });
      return amount;
    },
    /** Cambia de sitio con un reflejo (mismo tamaño: el cambio es limpio) */
    swap() {
      const e = this.enemy;
      const fakes = this.liveFakes();
      if (e.dead || !fakes.length) return false;
      const f = fakes[Math.floor(Math.random() * fakes.length)];
      const a = { x: e.x, y: e.y };
      const b = { x: f.x, y: f.y };
      const Body = M().Body;
      for (const [who, p] of [[e, b], [f, a]]) {
        this.api.burst('spark', who.x, who.y, 10, 0xe0e0e0);
        Body.setPosition(who.body, p);
        Body.setVelocity(who.body, { x: 0, y: 0 });
        this.anims.appear(who, { from: 'pop', duration: 300 });
      }
      for (const o of fakes) if (o !== f) this.anims.jumpUp(o, 16, 260);
      this.swaps = (this.swaps || 0) + 1;
      sfx('w11_clone_swap');
      return true;
    },
    onTurnResolved() {
      if (this.illusion) return null;
      const e = this.enemy;
      this.missed = false;
      if (this.revealed) {
        this.revealed = false;
        if (alive(this.star)) this.star.setVisible(false);
      }
      if (e.dead || e.frozen || e.stunned || !this.liveFakes().length) return null;
      this.turns++;
      if (this.turns % (this.cfg.shuffle ?? 2)) return null;
      return turnAction(this, () => this.swap(), 1100);
    },
    onDeath() {
      const e = this.enemy;
      if (this.illusion) {
        this.api.floatText(e.x, e.y - e.radius - 40, '¡Era un reflejo!', { color: '#E0E0E0', size: 28 });
        sfx('w11_clone_pop', { minGap: 0.1 });
        return;
      }
      sfx('w11_clone_down');
      // sin el auténtico, los reflejos se deshacen
      for (const f of this.liveFakes()) {
        this.api.burst('spark', f.x, f.y, 10, 0xe0e0e0);
        this.api.removeEnemy(f, { fade: 320 });
      }
    },
    qa() {
      return { illusion: this.illusion, fakes: this.illusion ? 0 : this.liveFakes().length, revealed: !!this.revealed, reveals: this.reveals || 0, swaps: this.swaps || 0, turns: this.turns };
    },
    destroy() {
      kill(this.star);
    },
  },

  // ===================================================================== DESTRUCTOR DE DIMENSIONES
  w11Destroyer: {
    spawn() {
      const e = this.enemy;
      const s = this.scene;
      if (!s.__w11dest || s.__w11dest.sys !== s.systems) s.__w11dest = { sys: s.systems, list: new Set(), clear: false };
      this.reg = s.__w11dest;
      this.reg.list.add(this);
      this.missed = false;
      this.core = img(s, 'fx_flash', e.x, e.y, DEPTHS.enemies + 0.2).setBlendMode('ADD').setTint(0xff4dd2).setAlpha(0.5);
      e.attach(this.core, { dx: -e.radius * 0.1, dy: e.radius * 0.15, follow: 'sprite' });
      this.refresh();
      hintOnce(this, 'destroyer', '¡Destructor de dimensiones! Mientras esté en pie, rompe tu línea de puntería: solo ves la mitad. ¡Acierta a la primera y la verás entera!');
    },
    refresh() {
      const s = this.scene;
      const reg = this.reg;
      const any = [...reg.list].some((b) => !b.enemy.dead && !b.enemy.frozen);
      s.aimDotLimit = any && !reg.clear ? Math.min(...[...reg.list].filter((b) => !b.enemy.dead).map((b) => b.cfg.limit ?? 0.45)) : 1;
    },
    update(t) {
      const e = this.enemy;
      if (alive(this.core)) this.core.setScale((e.radius * (1.3 + 0.25 * Math.sin(t * 0.006))) / 64).setAlpha(this.reg.clear ? 0.2 : 0.4 + 0.2 * Math.sin(t * 0.009));
      if (!e.isMoving && e.body.speed < 0.4) e.scaleMul.y = 1 + Math.sin(t * 0.003 + e.breathPhase) * 0.03;
    },
    onAnswer({ correct }) {
      if (this.enemy.dead) return;
      if (!correct) {
        this.missed = true;
        return;
      }
      if (this.missed || this.reg.clear) return;
      this.reg.clear = true;
      this.clears = (this.clears || 0) + 1;
      this.refresh();
      sfx('w11_destroyer_clear', { minGap: 0.3 });
      this.enemy.bark('¡Grrr! ¡Mi caos!', '#FF9CF0', 0, 26);
      this.api.toast('¡Acierto a la primera! Ves la línea entera', { duration: 1400 });
    },
    onTurnResolved() {
      this.missed = false;
      if (this.reg.clear) {
        this.reg.clear = false;
        this.refresh();
      }
      return null;
    },
    onDamage(amount) {
      if (amount > 3) sfx('w11_destroyer_hit', { minGap: 0.2 });
      return amount;
    },
    onDeath() {
      const e = this.enemy;
      const s = this.scene;
      const { api } = this;
      this.reg.list.delete(this);
      this.refresh();
      const x = e.x;
      const y = e.y;
      const radius = this.cfg.radius ?? 190;
      sfx('w11_implode');
      const v = img(s, 'bp_void', x, y, DEPTHS.fx + 1).setScale(0.05);
      const full = (radius * 1.5) / Math.max(v.width, v.height);
      s.tweens.add({ targets: v, scale: full, angle: 220, duration: 420, ease: 'Quad.easeOut' });
      s.tweens.add({ targets: v, scale: 0, alpha: 0, angle: 520, delay: 520, duration: 380, ease: 'Quad.easeIn', onComplete: () => v.destroy() });
      api.floatText(x, y - e.radius - 60, '¡Implosión!', { color: '#FF9CF0', size: 34 });
      api.after(300, () => {
        if (!s.sys.isActive()) return;
        api.shake(220, 0.009);
        this.imploded = true;
        for (const b of api.blocksInRadius(x, y, radius)) {
          if (b.body.isStatic || b.invulnerable) continue;
          const d = Math.max(30, Math.hypot(b.x - x, b.y - y));
          M().Sleeping.set(b.body, false);
          M().Body.setVelocity(b.body, { x: ((x - b.x) / d) * 7, y: ((y - b.y) / d) * 7 - 1 });
          api.damage(b, this.cfg.damage ?? 55, { type: 'explosion', by: 'dimdestroyer' });
        }
        for (const o of api.enemiesInRadius(x, y, radius)) if (o !== e && o.kind !== 'boss') api.damage(o, 22, { type: 'explosion', by: 'dimdestroyer' });
      });
    },
    qa() {
      return { limit: this.scene.aimDotLimit, clear: this.reg.clear, clears: this.clears || 0 };
    },
    destroy() {
      if (this.reg) this.reg.list.delete(this);
      if (this.scene) this.scene.aimDotLimit = 1;
      kill(this.core);
    },
  },
};
