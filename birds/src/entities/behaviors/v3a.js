// COMPORTAMIENTOS de los enemigos 3.0 — grupo A (agente "enemies-a"). Tipos en data/enemies/v3a.js.
// Formato y ganchos: entities/behaviors/index.js. `this` = {enemy, scene, api, cfg, id, anims}.
//
// Ids (todos configurables con {id, ...cfg} en el tipo o en la entrada del nivel):
//   burrower    Topo: asoma por montones de tierra AVISADOS; bajo tierra no se le puede tocar.
//               El reloj solo corre mientras el jugador apunta y se para al lanzar (justo).
//               cfg {holes:[x…] | count=2, range=380, outMs=5200, hiddenMs=2400}
//   coinThief   Murciélago ladrón: vuela, roba monedas del nivel y objetos (PickupsSystem) al final del
//               turno y huye tras `fleeAfter` turnos. Derribado: devuelve el botín + premio.
//               cfg {startCoins=4, amount=3, bonus=6, fleeAfter=3, flee=true, radius=70, speed, reach=900}
//   mimic       Camaleón: se disfraza del bloque que tiene al lado (solo se le ven los ojos) y casi no
//               recibe daño; se descubre con un acierto a la primera, un golpe cercano o un bloque roto al lado.
//               cfg {revealRadius=180, hiddenMult=0.1, coverCap=0.6, hop=340}
//   webCrawler  Araña mecánica: cuelga de un hilo (de un bloque o del cielo), sube y baja, y cada 2 turnos
//               se cambia de estructura. Cortar el hilo (o romper su apoyo) la hace caer y la estropea.
//               cfg {anchor:{x,y}, anchors:[{x,y,len}], anchorY=-30, amp, every=2, hangMult=0.15, fallDamage, len=110}
//   frontShield Caballero de hierro: el escudo para lo que llega de FRENTE; débil por arriba, por detrás
//               y a las explosiones. Cada 2 aciertos seguidos baja la guardia durante un disparo.
//               cfg {front:'left'|'right', arc=1.15, frontMult=0.03, backMult=1.3, groundMult=0.03, explosionMult=1.6, streak=2}
//   shellGuard  Tortuga: si está ALERTA (!) se mete en el caparazón cuando el pájaro se acerca y todo
//               rebota. Con racha de 2 aciertos se despista (?), y tras esconderse queda cansada un disparo.
//               cfg {senseRadius=250, explosionMult=0.5, streak=2}
//   regrow      Gólem de cristal: pierde trozos al recibir daño; el turno en que nadie le da, regenera uno.
//               Como mucho pierde media vida por turno. cfg {regen=0.25, chunks=3, maxPerTurn=0.5}
//   domeGuard   Guardián de escudo: cúpula que anula el daño de pájaros e impactos a los enemigos de
//               dentro (a él no). Se apaga al vencerlo o, durante un disparo, cada 2 aciertos seguidos.
//               cfg {radius=190, streak=2, explosionMult=0.5}
//
// Reglas (8-9 años): todo se AVISA (montón que tiembla, flecha, «!», cúpula visible), todo tiene una
// forma clara de vencerse y un fallo matemático nunca hace perder ni quita nada del guardado.

import AudioManager from '../../core/AudioManager.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import { DEPTHS, FONTS, GROUND_Y, WORLD_W, GAME_W } from '../../config/constants.js';
import { helpers } from './general.js';
import { segDist, BirdTouch } from '../../systems/util.js';

const { settled, betweenShots, turnAction } = helpers;
const M = () => Phaser.Physics.Matter.Matter;
const sfx = (name, opts) => AudioManager.play(name, opts);
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, k)));
const isHit = (source) => !!source && (source.type === 'bird' || source.type === 'impact');

/** Pista de mecánica una sola vez por partida (cola de scene.api.hint: solo se ve al apuntar) */
function hintOnce(beh, key, text, opts = {}) {
  const sys = beh.scene.systems;
  if (!sys) return;
  if (!sys.__eaHints) sys.__eaHints = new Set();
  if (sys.__eaHints.has(key)) return;
  sys.__eaHints.add(key);
  beh.api.hint(text, { color: 0x5e35b1, duration: 3200, ...opts });
}

/** Rótulo pequeño que sigue al enemigo por encima de la cabeza («!», «?», contador…) */
function makeTag(beh, text, color = '#FFFFFF', size = 34) {
  const e = beh.enemy;
  const t = beh.scene.add
    .text(e.x, e.y, text, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: `${size}px`, color, stroke: '#2B2D42', strokeThickness: 7 })
    .setOrigin(0.5)
    .setDepth(DEPTHS.floatText - 2);
  e.attach(t, { dx: 0, dy: -e.radius * 1.9, follow: 'body' });
  return t;
}

/** Quita un adorno con un pequeño desvanecido (sin dejar tweens colgando si la escena se cierra) */
function fadeOut(scene, obj, ms = 220) {
  if (!obj || !obj.scene) return;
  scene.tweens.add({ targets: obj, alpha: 0, duration: ms, onComplete: () => obj.destroy() });
}

/** Distancia del centro del enemigo al rectángulo (AABB) de un bloque */
function boxDist(e, block) {
  const bb = block.body.bounds;
  const dx = Math.max(bb.min.x - e.x, 0, e.x - bb.max.x);
  const dy = Math.max(bb.min.y - e.y, 0, e.y - bb.max.y);
  return Math.hypot(dx, dy);
}

const straight = (block) => Math.abs(Math.sin(2 * block.body.angle)) <= 0.2;

export default {
  // ===================================================================== TOPO EXCAVADOR
  burrower: {
    spawn() {
      const e = this.enemy;
      this.phase = 'out'; // out | down | hidden | up
      this.clock = 0;
      this.locked = false; // pájaro en el aire: el topo no cambia de estado
      this.k = 1;
      this.holes = null;
      this.cur = 0;
      this.next = -1;
      this.warned = false;
      this.tries = 0;
      this.pos = { x: e.x, y: e.y };
      this.mask = e.body.collisionFilter.mask;
      PlaceholderFactory.ensure(this.scene, 'fx_ea_mound');
    },
    addHole(x) {
      const e = this.enemy;
      const h = { x, y: GROUND_Y - e.radius - 1 };
      h.scale = (e.radius * 2.7) / 128;
      h.img = this.scene.add
        .image(x, GROUND_Y + 5, 'fx_ea_mound')
        .setOrigin(0.5, 1)
        .setDepth(DEPTHS.enemies - 1)
        .setScale(h.scale * 0.1);
      this.scene.tweens.add({ targets: h.img, scaleX: h.scale, scaleY: h.scale, duration: 300, ease: 'Back.easeOut' });
      this.holes.push(h);
      return h;
    },
    initHoles() {
      const e = this.enemy;
      this.holes = [];
      this.addHole(e.x);
      if (Array.isArray(this.cfg.holes)) this.cfg.holes.forEach((x) => this.addHole(x));
      else {
        const range = this.cfg.range ?? 380;
        const n = this.cfg.count ?? 2;
        for (let i = 0; i < n; i++) {
          const s = this.api.findGroundSpot(e.radius, { minX: Math.max(760, e.x - range), maxX: Math.min(WORLD_W - 90, e.x + range), step: 40, avoid: this.holes, margin: 14 });
          if (s) this.addHole(s.x);
        }
      }
    },
    /** k = 1 fuera del todo, 0 bajo tierra (el dibujo se aplasta contra el suelo) */
    setVisual(k) {
      const e = this.enemy;
      e.scaleMul.y = Math.max(0.03, k);
      e.scaleMul.x = 1 + (1 - k) * 0.12;
      e.animOffsetY = e.radius * 1.05 * (1 - k);
      e.visualAlpha = k < 0.06 ? 0 : 1;
    },
    hide() {
      const e = this.enemy;
      const b = e.body;
      const sup = e.findSupport();
      if (e.isMoving || !sup || !sup.ground || b.speed > 1.5) return false; // solo excava en el suelo
      this.phase = 'down';
      this.k = 1;
      this.pos = { x: e.x, y: e.y };
      this.clock = 0;
      this.warned = false;
      this.next = -1;
      this.tries = 0;
      e.invulnerable = true;
      b.collisionFilter.mask = 0;
      b.ignoreGravity = true;
      sfx('ea_mole_hide', { minGap: 0.2 });
      this.api.burst('dust', e.x, GROUND_Y - 6, 10, 0x8d6e63);
      return true;
    },
    pickNext() {
      const e = this.enemy;
      const r = e.radius;
      const n = this.holes.length;
      for (let i = 1; i <= n; i++) {
        const j = (this.cur + i) % n;
        if (j === this.cur && n > 1) continue;
        const h = this.holes[j];
        if (e.isSpotFree(h.x, h.y, r * 0.92)) return (this.next = j);
      }
      // todos tapados (les ha caído algo encima): cava una salida nueva
      const s = this.api.findGroundSpot(r, { minX: 760, maxX: WORLD_W - 90, step: 40 });
      if (s) {
        this.addHole(s.x);
        return (this.next = this.holes.length - 1);
      }
      this.tries++;
      if (this.tries >= 5) return (this.next = this.cur); // nunca se queda atrapado para siempre
      return -1;
    },
    warn() {
      const h = this.holes[this.next];
      if (!h) return;
      this.warned = true;
      this.scene.tweens.add({ targets: h.img, scaleY: h.scale * 1.4, duration: 110, yoyo: true, repeat: 2 });
      this.api.burst('dust', h.x, GROUND_Y - 8, 8, 0x8d6e63);
      this.api.warnRing(h.x, h.y, this.enemy.radius * 1.25, { ms: 700, color: 0xa1887f });
      sfx('ea_mole_dig', { minGap: 0.2 });
    },
    update(t, dt) {
      const e = this.enemy;
      const sc = this.scene;
      const b = e.body;
      const Body = M().Body;
      if (!this.holes) {
        if (!settled(sc) || !e.isGrounded()) return;
        const sup = e.findSupport();
        if (!sup || !sup.ground) return;
        this.initHoles();
      }
      const outMs = this.cfg.outMs ?? 5200;
      const hiddenMs = this.cfg.hiddenMs ?? 2400;
      const aiming = sc.state === 'AIM' && !this.locked;
      if (this.phase === 'out') {
        if (!aiming) return;
        this.clock += dt;
        if (!this.blinked && this.clock > outMs - 800) {
          this.blinked = true; // aviso: tiembla antes de esconderse
          this.anims.shake(e, 600, 2.5);
        }
        if (this.clock > outMs && !this.hide()) this.clock = outMs - 900;
        return;
      }
      // bajo tierra o en transición: el cuerpo no se mueve ni choca
      Body.setPosition(b, this.pos);
      Body.setVelocity(b, { x: 0, y: 0 });
      if (this.phase === 'down') {
        this.k = Math.max(0, this.k - dt / 360);
        this.setVisual(this.k);
        if (this.k <= 0) {
          this.phase = 'hidden';
          this.clock = 0;
        }
        return;
      }
      if (this.phase === 'hidden') {
        if (aiming) this.clock += dt;
        if (this.next < 0 && this.pickNext() < 0) {
          this.clock = Math.min(this.clock, hiddenMs - 900);
          return;
        }
        if (!this.warned) {
          if (this.clock > hiddenMs - 750) {
            this.warn();
            this.clock = hiddenMs - 750;
          }
          return;
        }
        if (this.clock > hiddenMs) {
          const h = this.holes[this.next];
          if (!e.isSpotFree(h.x, h.y, e.radius * 0.92) && this.tries < 5) {
            // le han tapado la salida mientras avisaba: busca otra
            this.tries++;
            this.next = -1;
            this.warned = false;
            this.clock = hiddenMs - 900;
            return;
          }
          this.cur = this.next;
          this.pos = { x: h.x, y: h.y };
          Body.setPosition(b, this.pos);
          this.phase = 'up';
          this.k = 0;
          sfx('ea_mole_pop', { minGap: 0.2 });
          this.api.burst('dust', h.x, GROUND_Y - 8, 12, 0x8d6e63);
        }
        return;
      }
      // 'up'
      this.k = Math.min(1, this.k + dt / 380);
      this.setVisual(this.k);
      if (this.k >= 1) {
        this.phase = 'out';
        this.clock = 0;
        this.blinked = false;
        this.tries = 0;
        b.collisionFilter.mask = this.mask;
        b.ignoreGravity = false;
        e.invulnerable = false;
        M().Sleeping.set(b, false);
        e.squash = 1;
      }
    },
    onAimStart() {
      this.locked = false;
      if (this.phase === 'out') {
        this.clock = 0;
        this.blinked = false;
      } else if (this.phase === 'hidden') {
        // al empezar a apuntar asoma enseguida: siempre hay una ventana para darle
        this.clock = Math.max(this.clock, (this.cfg.hiddenMs ?? 2400) - 800);
      }
      hintOnce(this, 'mole', 'El topo se esconde bajo tierra.\n¡Dispara cuando asome por un montón!');
    },
    onLaunch() {
      this.locked = true;
    },
    onDamage(amount) {
      return this.phase === 'out' ? amount : 0;
    },
    onDeath() {
      this.api.burst('dust', this.enemy.x, GROUND_Y - 8, 14, 0x8d6e63);
    },
    destroy() {
      const dead = this.enemy.dead;
      for (const h of this.holes || []) {
        if (!h.img || !h.img.scene) continue;
        if (dead) fadeOut(this.scene, h.img, 600);
        else h.img.destroy();
      }
      this.holes = [];
    },
  },

  // ===================================================================== MURCIÉLAGO LADRÓN
  coinThief: {
    spawn() {
      const e = this.enemy;
      const s = this.scene;
      e.body.ignoreGravity = true;
      this.home = { x: e.x, y: e.y };
      this.ph = this.cfg.phase ?? Math.random() * Math.PI * 2;
      this.dir = 1;
      this.mode = 'fly'; // fly | knocked | return | steal | flee
      this.route = null;
      this.bag = this.cfg.startCoins ?? 4;
      this.turns = 0;
      this.loot = null;
      this.mask = e.body.collisionFilter.mask;
      // botín a la vista: moneda + contador
      this.coinImg = s.add.image(0, 0, 'icon_coin').setDepth(DEPTHS.floatText - 2);
      this.coinImg.setScale(24 / Math.max(1, this.coinImg.width));
      this.label = s.add
        .text(0, 0, String(this.bag), { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '24px', color: '#FFE082', stroke: '#4E342E', strokeThickness: 5 })
        .setOrigin(0, 0.5)
        .setDepth(DEPTHS.floatText - 2);
      e.attach(this.coinImg, { dx: -12, dy: -e.radius * 2.05, follow: 'body' });
      e.attach(this.label, { dx: 4, dy: -e.radius * 2.05, follow: 'body' });
    },
    pathPos(ph = this.ph) {
      const R = this.cfg.radius ?? 70;
      return { x: this.home.x + Math.cos(ph) * R, y: this.home.y + Math.sin(ph * 2) * R * 0.35 };
    },
    place(p) {
      const e = this.enemy;
      const b = e.body;
      const Body = M().Body;
      const dx = p.x - b.position.x;
      Body.setPosition(b, p);
      Body.setVelocity(b, { x: 0, y: 0 });
      Body.setAngle(b, 0);
      Body.setAngularVelocity(b, 0);
      if (Math.abs(dx) > 0.05) e.sprite.setFlipX(dx > 0);
    },
    /** Vuelo guiado por puntos, sin chocar con nada (robar, huir, volver a su sitio) */
    startRoute(pts, ms, { onLeg = null, onDone = null } = {}) {
      const b = this.enemy.body;
      b.collisionFilter.mask = 0;
      b.ignoreGravity = true;
      M().Sleeping.set(b, false);
      this.route = { pts, i: 0, k: 0, ms, onLeg, onDone };
    },
    stepRoute(dt) {
      const r = this.route;
      r.k += dt / r.ms;
      const a = r.pts[r.i];
      const c = r.pts[r.i + 1];
      const k = ease(r.k);
      this.place({ x: lerp(a.x, c.x, k), y: lerp(a.y, c.y, k) });
      if (r.k < 1) return;
      r.i++;
      r.k = 0;
      if (r.onLeg) r.onLeg(r.i);
      if (r.i >= r.pts.length - 1) {
        this.route = null;
        this.enemy.body.collisionFilter.mask = this.mask;
        if (r.onDone) r.onDone();
      }
    },
    update(t, dt) {
      const e = this.enemy;
      e.animOffsetY = Math.sin(t * 0.02) * 4; // aleteo
      if (this.mode === 'knocked') {
        if (t < this.until) return;
        this.mode = 'return';
        e.bark('¡Otra vez arriba!', '#FFFFFF', 0, 22);
        this.startRoute([{ x: e.x, y: e.y }, this.pathPos()], 900, { onDone: () => (this.mode = 'fly') });
      }
      if (this.route) return this.stepRoute(dt);
      if (this.mode !== 'fly') return;
      const nph = this.ph + this.dir * (this.cfg.speed ?? 0.0016) * dt;
      const p = this.pathPos(nph);
      if (!e.isSpotFree(p.x, p.y, e.radius * 0.9)) {
        this.dir *= -1; // algo le tapa el camino: da la vuelta
        M().Body.setVelocity(e.body, { x: 0, y: 0 });
        return;
      }
      this.ph = nph;
      this.place(p);
    },
    findPickup() {
      const ps = this.scene.systems && this.scene.systems.get('PickupsSystem');
      if (!ps || !Array.isArray(ps.items)) return null;
      const e = this.enemy;
      const reach = this.cfg.reach ?? 900;
      let best = null;
      for (const it of ps.items) {
        if ((it.state !== 'ready' && it.state !== 'locked') || !it.view || !it.view.scene) continue;
        const d = Math.hypot(it.x - e.x, it.y - e.y);
        if (d <= reach && (!best || d < best.d)) best = { it, d };
      }
      return best ? best.it : null;
    },
    grab(item) {
      const e = this.enemy;
      if ((item.state !== 'ready' && item.state !== 'locked') || !item.view || !item.view.scene) return;
      item.prevState = item.state;
      item.state = 'stolen'; // PickupsSystem lo ignora mientras tanto (ni se recoge ni cuenta aciertos)
      this.loot = item;
      item.view.setScale(0.6);
      e.attach(item.view, { dx: 0, dy: e.radius + 24, follow: 'body' });
      sfx('ea_bat_steal');
      this.api.floatText(item.x, item.y - 50, '¡Robado!', { color: '#FF8A80', size: 32 });
    },
    countdown() {
      const e = this.enemy;
      if (e.dead || this.cfg.flee === false) return;
      const left = (this.cfg.fleeAfter ?? 3) - this.turns;
      if (left > 0) e.bark(left === 1 ? '¡Me voy en 1 turno!' : `¡Me voy en ${left} turnos!`, '#FFE082', 0, 24);
    },
    flee() {
      const e = this.enemy;
      this.mode = 'flee';
      sfx('ea_bat_flee');
      this.api.banner('¡El murciélago ladrón se escapa!', { ms: 1300, size: 48, color: '#FFE082', stroke: '#4E342E' });
      const p0 = { x: e.x, y: e.y };
      const out = { x: Math.min(WORLD_W + 90, e.x + 640), y: -140 };
      this.startRoute([p0, { x: p0.x + 180, y: p0.y - 110 }, out], 560, {
        onDone: () => {
          if (this.loot) this.api.toast('El murciélago se llevó el tesoro… ¡la próxima vez derríbalo antes!', { color: 0x6d4c41, duration: 2200 });
          this.api.removeEnemy(e, { fade: 120 });
        },
      });
    },
    onTurnResolved() {
      const e = this.enemy;
      if (e.dead || e.frozen || this.mode !== 'fly' || this.route) return null;
      this.turns++;
      const focusX = e.x - GAME_W / 2;
      if (this.cfg.flee !== false) {
        // si solo quedan ladrones, se van ya: nunca bloquean la victoria
        const others = this.api.enemies().filter((o) => o !== e && !(o.getBehavior && o.getBehavior('coinThief')));
        if (this.turns >= (this.cfg.fleeAfter ?? 3) || others.length === 0) {
          this.flee();
          return { waitMs: 1500, focusX };
        }
      }
      const item = !this.loot ? this.findPickup() : null;
      if (item) {
        this.mode = 'steal';
        sfx('ea_bat_squeak');
        this.api.warnArrow(e.x, e.y, item.x, item.y, { ms: 450, color: 0xffc93c });
        this.startRoute([{ x: e.x, y: e.y }, { x: item.x, y: item.y - e.radius * 0.7 }, this.pathPos()], 620, {
          onLeg: (i) => i === 1 && this.grab(item),
          onDone: () => {
            this.mode = 'fly';
            this.countdown();
          },
        });
        return { waitMs: 1700, focusX: (e.x + item.x) / 2 - GAME_W / 2 };
      }
      const k = this.api.stealCoins(this.cfg.amount ?? 3, e.x, e.y - e.radius * 2.4);
      if (k > 0) {
        this.bag += k;
        this.label.setText(String(this.bag));
        this.scene.tweens.add({ targets: this.label, scale: 1.4, duration: 140, yoyo: true });
        sfx('ea_bat_steal');
        this.anims.jumpUp(e, 16, 300);
      } else sfx('ea_bat_squeak', { minGap: 0.3 });
      this.countdown();
      return null;
    },
    onHit(other, vRel) {
      const e = this.enemy;
      if (this.mode !== 'fly' || e.dead || !other || other.kind !== 'bird' || vRel < 1.5) return;
      // tocado en el aire: cae mareado un momento
      this.mode = 'knocked';
      const ms = this.cfg.knockMs ?? 1100;
      this.until = this.api.time + ms;
      e.body.ignoreGravity = false;
      e.stun(ms);
    },
    onDeath() {
      const e = this.enemy;
      const s = this.scene;
      const x = e.x;
      const y = e.y;
      const it = this.loot;
      this.loot = null;
      if (it && it.view && it.view.scene) {
        // el tesoro vuelve a su sitio y se puede recoger otra vez
        e.detach(it.view, false);
        it.state = it.prevState || 'ready';
        s.tweens.add({ targets: it.view, x: it.x, y: it.y, scale: 1, duration: 600, ease: 'Back.easeOut' });
      }
      const total = this.bag + (this.cfg.bonus ?? 6);
      this.api.addLevelCoins(total, x, y - e.radius - 30);
      for (let i = 0; i < Math.min(12, total); i++) {
        const c = s.add.image(x, y, 'icon_coin').setDepth(DEPTHS.fx).setScale(0.22);
        const tx = x + (Math.random() - 0.5) * 220;
        const ty = y - 60 - Math.random() * 110;
        s.tweens.add({ targets: c, x: tx, y: ty, duration: 360, ease: 'Quad.easeOut' });
        s.tweens.add({ targets: c, y: ty + 140, alpha: 0, delay: 360, duration: 520, ease: 'Quad.easeIn', onComplete: () => c.destroy() });
      }
      sfx('ea_bat_return');
      this.api.toast(it ? `¡Recuperas el tesoro y ${total} monedas!` : `¡Recuperas ${total} monedas del ladrón!`, { icon: 'icon_coin', color: 0xffc93c });
    },
    destroy() {
      // huyó con el botín (o se cierra la escena): el objeto no vuelve en esta partida
      const it = this.loot;
      this.loot = null;
      this.route = null;
      if (it && it.view && it.view.scene) {
        this.enemy.detach(it.view, false);
        it.view.setVisible(false);
      }
    },
  },

  // ===================================================================== CAMALEÓN
  mimic: {
    spawn() {
      this.camoOn = false;
      this.shots = 0; // disparos que seguirá a la vista
      this.over = null;
      this.eyes = null;
      this.ready = false;
      this.revealedAt = -1e9;
      this.nextBlink = 0;
      PlaceholderFactory.ensure(this.scene, 'fx_ea_eyes');
    },
    nearBlock() {
      const e = this.enemy;
      let best = null;
      for (const b of this.api.blocks()) {
        if (!b.body || b.body.isSensor || b.material === 'tnt') continue;
        const d = boxDist(e, b) - e.radius;
        if (d <= 30 && (!best || d < best.d)) best = { b, d };
      }
      return best ? best.b : null;
    },
    /** Se disfraza del bloque vecino. Devuelve false si no tiene ninguno al lado. */
    camo() {
      const e = this.enemy;
      const s = this.scene;
      if (this.camoOn || e.dead) return this.camoOn;
      const b = this.nearBlock();
      if (!b) return false;
      const sq = `block_${b.material}_sq`;
      const key = s.textures.exists(sq) ? sq : b.texBase;
      const size = e.radius * 2.15;
      this.over = s.add
        .image(e.x, e.y, key)
        .setDepth(DEPTHS.enemies + 0.4)
        .setAlpha(0);
      this.over.setDisplaySize(size, size);
      this.eyes = s.add
        .image(e.x, e.y, 'fx_ea_eyes')
        .setDepth(DEPTHS.enemies + 0.5)
        .setAlpha(0);
      this.eyes.setScale((e.radius * 1.25) / 96);
      e.attach(this.over, { dx: 0, dy: 0, rotate: true, follow: 'body' });
      e.attach(this.eyes, { dx: -e.radius * 0.12, dy: -e.radius * 0.18, rotate: true, follow: 'body' });
      s.tweens.add({ targets: this.over, alpha: 0.96, duration: 420 });
      s.tweens.add({ targets: this.eyes, alpha: 1, duration: 420 });
      this.anims.fadeTo(e, 0, 420);
      this.camoOn = true;
      this.material = b.material;
      sfx('ea_camo', { minGap: 0.2 });
      return true;
    },
    reveal(shots = 1, why = '') {
      const e = this.enemy;
      if (!this.camoOn || e.dead) return false;
      this.camoOn = false;
      this.shots = shots;
      this.revealedAt = this.api.time;
      this.revealedBy = why;
      for (const o of [this.over, this.eyes]) {
        if (!o) continue;
        e.detach(o, false);
        fadeOut(this.scene, o, 220);
      }
      this.over = this.eyes = null;
      this.anims.fadeTo(e, 1, 220);
      this.anims.jumpUp(e, 22, 320);
      this.api.burst('spark', e.x, e.y, 10, 0xb9f6ca);
      e.bark(why === 'answer' ? '¡Me has descubierto!' : '¡Te vi!', '#B9F6CA', 0, 26);
      sfx('ea_reveal', { minGap: 0.15 });
      return true;
    },
    update(t) {
      const e = this.enemy;
      if (!this.ready) {
        if (!settled(this.scene) || !e.isGrounded()) return;
        this.ready = true;
        this.camo();
        return;
      }
      if (this.camoOn && this.eyes && t > this.nextBlink) {
        // parpadeo: la pista para encontrarlo
        this.nextBlink = t + 1600 + Math.random() * 1800;
        const k = this.eyes.scaleX;
        this.scene.tweens.add({ targets: this.eyes, scaleY: k * 0.12, duration: 90, yoyo: true });
        this.api.burst('spark', e.x + (Math.random() - 0.5) * e.radius, e.y - e.radius * 0.6, 1, 0xb9f6ca);
      }
    },
    onAimStart() {
      if (this.camoOn) hintOnce(this, 'chameleon', 'Hay un camaleón disfrazado de bloque: ¡busca sus ojos!\nAcertar a la primera o un golpe cerca lo descubre.');
    },
    onAnswer({ correct }) {
      // solo lo descubre un acierto A LA PRIMERA (tras un fallo la pregunta se repite: ese acierto no cuenta)
      if (!correct) this.missed = true;
      else if (this.camoOn && !this.missed) this.reveal(1, 'answer');
    },
    onLaunch() {
      this.missed = false;
      // si el disparo sale con él camuflado, el disfraz lo protege todo ese disparo (aunque lo descubran)
      if (this.camoOn) this.coverShot = true;
    },
    onBirdImpact(bird, other, vRel, point) {
      if (!this.camoOn || vRel < 2 || !point) return;
      const e = this.enemy;
      if (Math.hypot(point.x - e.x, point.y - e.y) <= (this.cfg.revealRadius ?? 180)) this.reveal(2, other === e ? 'hit' : 'near');
    },
    onBlockBroken(block) {
      if (!this.camoOn || !block) return;
      const e = this.enemy;
      if (Math.hypot(block.x - e.x, block.y - e.y) <= (this.cfg.revealRadius ?? 180) + 20) this.reveal(2, 'near');
    },
    onDamage(amount, source) {
      const e = this.enemy;
      const mult = this.cfg.hiddenMult ?? 0.1;
      if (this.camoOn) {
        if (source && source.type === 'explosion') {
          this.reveal(2, 'near');
          return amount * 0.5;
        }
        if (!isHit(source)) return amount;
        if (amount >= 3) e.bark('¡Camuflado!', '#B9F6CA', 700, 24);
        return this.covered(amount * mult);
      }
      // descubierto EN este disparo: el disfraz todavía lo protege hasta que acabe el turno
      if (this.coverShot && isHit(source)) return this.covered(amount * mult);
      return amount;
    },
    /** Con el disfraz puesto, un disparo entero nunca le quita más del 60 % de la vida */
    covered(amount) {
      const left = this.enemy.maxHp * (this.cfg.coverCap ?? 0.6) - (this.coverLost || 0);
      const a = Math.max(0, Math.min(amount, left));
      this.coverLost = (this.coverLost || 0) + a;
      return a;
    },
    /** Otro bloque recto y libre donde subirse a esconderse */
    pickSpot() {
      const e = this.enemy;
      const r = e.radius;
      const sup = e.findSupport();
      const spots = [];
      for (const b of this.api.blocks()) {
        if (!b.body || b.body.isSensor || b.mover || b.material === 'tnt' || !straight(b)) continue;
        if (sup && sup.entity === b) continue;
        const bb = b.body.bounds;
        if (bb.max.x - bb.min.x < r * 1.5) continue;
        const sp = { x: b.x, y: bb.min.y - r - 2 };
        const d = Math.abs(sp.x - e.x);
        if (d < 60 || d > (this.cfg.hop ?? 340) || sp.y < 140 || sp.x < 700) continue;
        if (e.isSpotFree(sp.x, sp.y, r * 0.95)) spots.push(sp);
      }
      return spots.length ? spots[Math.floor(Math.random() * spots.length)] : null;
    },
    onTurnResolved() {
      const e = this.enemy;
      this.coverShot = false;
      this.coverLost = 0;
      if (e.dead || e.frozen || this.camoOn || !this.ready) return null;
      this.shots--;
      if (this.shots > 0 || !e.isGrounded()) return null;
      const spot = this.pickSpot();
      if (!spot && !this.nearBlock()) {
        this.shots = 1; // sin bloques cerca no puede esconderse: se queda a la vista
        return null;
      }
      return turnAction(
        this,
        () => {
          if (!spot) return this.camo();
          this.anims.crouch(e, 260);
          this.api.after(260, () => {
            if (e.dead || e.frozen) return;
            e.sprite.setFlipX(spot.x > e.x);
            sfx('enemy_hop');
            e.hopTo(spot.x, spot.y, {
              ms: 620,
              height: Math.max(80, e.y - spot.y + 80),
              onDone: () => {
                e.sprite.setFlipX(false);
                this.anims.moveSquash(e, 0.22);
                if (!this.camo()) this.shots = 1;
              },
            });
          });
        },
        spot ? 1700 : 1100,
      );
    },
    destroy() {
      for (const o of [this.over, this.eyes]) if (o && o.scene && !this.enemy.dead) o.destroy();
      this.over = this.eyes = null;
    },
  },

  // ===================================================================== ARAÑA MECÁNICA
  webCrawler: {
    spawn() {
      const e = this.enemy;
      e.body.ignoreGravity = true;
      this.home = { x: e.x, y: e.y };
      this.mode = 'hang'; // hang | move | fall | ground
      this.anchor = null;
      this.ph = this.cfg.phase ?? Math.random() * Math.PI * 2;
      this.swing = 0;
      this.turns = 0;
      this.mask = e.body.collisionFilter.mask;
      this.touch = new BirdTouch();
      this.g = this.scene.add.graphics().setDepth(DEPTHS.enemies - 1);
    },
    skyY() {
      return this.cfg.anchorY ?? -30;
    },
    anchorPos(a = this.anchor) {
      if (a.block && a.block.body) return { x: a.block.x + a.dx, y: a.block.body.bounds.max.y };
      return { x: a.x, y: a.y };
    },
    /** Primer anclaje: el punto indicado, el bloque que tenga justo encima o, si no, el cielo */
    initAnchor() {
      const e = this.enemy;
      const r = e.radius;
      const c = this.cfg.anchor;
      if (c) return (this.anchor = { block: null, x: c.x ?? e.x, y: c.y ?? this.skyY(), len: Math.max(24, e.y - r - (c.y ?? this.skyY())) });
      let best = null;
      for (const b of this.api.blocks()) {
        if (!b.body || b.body.isSensor) continue;
        const bb = b.body.bounds;
        if (e.x < bb.min.x + 6 || e.x > bb.max.x - 6 || bb.max.y > e.y - r + 2) continue;
        if (e.y - bb.max.y > (this.cfg.maxLen ?? 460)) continue;
        if (!best || bb.max.y > best.body.bounds.max.y) best = b;
      }
      if (best) return (this.anchor = { block: best, dx: e.x - best.x, len: Math.max(24, e.y - r - best.body.bounds.max.y) });
      return (this.anchor = { block: null, x: e.x, y: this.skyY(), len: Math.max(24, e.y - r - this.skyY()) });
    },
    amp(a = this.anchor) {
      return this.cfg.amp ?? Math.min(46, a.len * 0.3);
    },
    /** Otro sitio del que colgarse: bajo otro bloque (preferido) o del cielo un poco más allá */
    pickAnchor() {
      const e = this.enemy;
      const r = e.radius;
      const cur = this.anchorPos();
      const far = (x) => Math.abs(x - cur.x) >= 70 && Math.abs(x - e.x) <= (this.cfg.reach ?? 520);
      if (Array.isArray(this.cfg.anchors)) {
        const list = this.cfg.anchors.filter((a) => Math.hypot(a.x - cur.x, a.y - cur.y) > 40);
        if (!list.length) return null;
        const a = list[Math.floor(Math.random() * list.length)];
        return { block: null, x: a.x, y: a.y, len: a.len ?? this.cfg.len ?? 90 };
      }
      const len = this.cfg.len ?? 110;
      const under = [];
      for (const b of this.api.blocks()) {
        if (!b.body || b.body.isSensor || b === this.anchor.block || !straight(b) || b.material === 'tnt') continue;
        const bb = b.body.bounds;
        if (bb.max.x - bb.min.x < r * 1.6 || !far(b.x) || b.x < 700) continue;
        const y = bb.max.y;
        if (y + len + r * 2 > GROUND_Y - 4) continue;
        if (!e.isSpotFree(b.x, y + len + r, r) || !e.isSpotFree(b.x, y + 26 + r, r * 0.8)) continue;
        under.push({ block: b, dx: 0, len });
      }
      if (under.length) return under[Math.floor(Math.random() * under.length)];
      const sky = [];
      const y = this.skyY();
      const hl = Math.max(60, this.home.y - r - y);
      for (const dx of [-240, 240, -420, 420]) {
        const x = this.home.x + dx;
        if (x < 760 || x > WORLD_W - 90 || !far(x)) continue;
        if (e.isSpotFree(x, y + hl + r, r)) sky.push({ block: null, x, y, len: hl });
      }
      return sky.length ? sky[Math.floor(Math.random() * sky.length)] : null;
    },
    threadEnd() {
      const sp = this.enemy.sprite;
      return { x: sp.x, y: sp.y - sp.displayHeight * sp.originY + 6 };
    },
    drawThread(a, alpha = 1) {
      const g = this.g;
      const end = this.threadEnd();
      g.clear();
      if (!a || end.y <= a.y) return;
      g.lineStyle(5, 0x4e342e, 0.9 * alpha).lineBetween(a.x, a.y, end.x, end.y);
      g.lineStyle(2, 0xd7b98e, alpha).lineBetween(a.x - 1, a.y, end.x - 1, end.y);
      if (a.y > 0) g.fillStyle(0x4e342e, alpha).fillCircle(a.x, a.y, 6);
    },
    hold(x, y) {
      const b = this.enemy.body;
      const Body = M().Body;
      Body.setPosition(b, { x, y });
      Body.setVelocity(b, { x: 0, y: 0 });
      Body.setAngle(b, 0);
      Body.setAngularVelocity(b, 0);
    },
    update(t, dt) {
      const e = this.enemy;
      const r = e.radius;
      if (this.mode === 'ground') {
        if (t > (this.nextSmoke || 0)) {
          this.nextSmoke = t + 700; // estropeada: echa humo
          this.api.burst('dust', e.x, e.y - r, 2, 0x616161);
        }
        return;
      }
      if (this.mode === 'fall') {
        const k = Math.min(1, (t - this.cutAt) / 420);
        // el trozo de hilo que queda arriba se recoge
        this.g.clear();
        if (this.snapA && k < 1) {
          const a = this.snapA;
          this.g.lineStyle(4, 0x4e342e, 1 - k).lineBetween(a.x, a.y, a.x + Math.sin(t * 0.03) * 8, a.y + (this.snapLen || 60) * (1 - k));
        }
        if (t - this.cutAt > 2600 && e.body.speed < 0.6) this.land();
        return;
      }
      if (!this.anchor) this.initAnchor();
      const a = this.anchor;
      if (a.block && (a.block.dead || !a.block.body || a.block.body.speed > 3)) return this.cut('block');
      const A = this.anchorPos();
      this.swing = Math.max(0, this.swing - dt * 0.012);
      e.animOffsetX = Math.sin(t * 0.009) * this.swing;
      if (this.mode === 'move') {
        const mv = this.mv;
        mv.k += dt / [450, 650, 520][mv.stage];
        const k = ease(mv.k);
        const short = 26;
        if (mv.stage === 0) {
          this.hold(A.x, A.y + lerp(mv.len0, short, k) + r);
          this.drawThread(A);
        } else if (mv.stage === 1) {
          const B = this.anchorPos(mv.to);
          this.hold(lerp(A.x, B.x, k), lerp(A.y, B.y, k) + short + r - Math.sin(Math.PI * k) * 36);
          this.drawThread(k < 0.5 ? A : B, Math.abs(1 - 2 * k));
          e.sprite.setFlipX(B.x > A.x);
        } else {
          this.hold(A.x, A.y + lerp(short, a.len, k) + r);
          this.drawThread(A);
        }
        if (mv.k >= 1) {
          mv.k = 0;
          mv.stage++;
          if (mv.stage === 1) e.body.collisionFilter.mask = 0; // cruza sin chocar
          if (mv.stage === 2) {
            this.anchor = mv.to;
            e.body.collisionFilter.mask = this.mask;
            e.sprite.setFlipX(false);
            sfx('ea_spider_reel', { minGap: 0.2 });
          }
          if (mv.stage === 3) {
            this.mode = 'hang';
            this.mv = null;
            this.ph = 0;
          }
        }
        return;
      }
      // colgada: sube y baja despacio por el hilo
      this.ph += dt * 0.0017;
      this.hold(A.x, A.y + a.len + Math.sin(this.ph) * this.amp() + r);
      this.drawThread(A);
    },
    onBirdUpdate(bird) {
      if (this.mode !== 'hang' || !this.anchor || this.enemy.dead) return;
      const A = this.anchorPos();
      const T = this.threadEnd();
      const top = Math.max(A.y, 0);
      const n = Math.max(1, Math.ceil((T.y - top) / 14));
      const R = (bird.radius || 24) + 4;
      this.touch.step(bird, (x0, y0, x1, y1) => {
        if (this.mode !== 'hang') return;
        for (let i = 0; i <= n; i++) {
          const k = i / n;
          const px = lerp(A.x, T.x, k);
          const py = lerp(top, T.y, k);
          if (segDist(px, py, x0, y0, x1, y1) <= R) return this.cut('bird', { x: px, y: py });
        }
      });
    },
    onBirdFinished(bird) {
      this.touch.forget(bird);
    },
    onBlockBroken(block) {
      if (this.anchor && this.anchor.block === block && (this.mode === 'hang' || this.mode === 'move')) this.cut('block');
    },
    /** Hilo cortado: cae con la gravedad y se estropea al chocar */
    cut(why, at = null) {
      const e = this.enemy;
      const b = e.body;
      if (e.dead || this.mode === 'fall' || this.mode === 'ground') return;
      const A = this.anchor ? this.anchorPos() : { x: e.x, y: e.y - 80 };
      this.snapA = why === 'block' ? null : { x: A.x, y: Math.max(A.y, 0) };
      this.snapLen = at ? Math.max(20, at.y - Math.max(A.y, 0)) : 60;
      this.mode = 'fall';
      this.mv = null;
      this.cutAt = this.api.time;
      e.animOffsetX = 0;
      b.ignoreGravity = false;
      b.collisionFilter.mask = this.mask;
      M().Sleeping.set(b, false);
      M().Body.setVelocity(b, { x: 0, y: 1.5 });
      sfx('ea_thread_snap');
      const p = at || this.threadEnd();
      this.api.burst('spark', p.x, p.y, 8, 0xffe0b2);
      this.api.floatText(e.x, e.y - e.radius - 46, '¡Hilo cortado!', { color: '#FFD54F', size: 32 });
    },
    land() {
      const e = this.enemy;
      if (this.mode !== 'fall' || e.dead) return;
      this.mode = 'ground';
      this.g.clear();
      sfx('ea_spider_crash');
      this.api.burst('spark', e.x, e.y + e.radius * 0.6, 14, 0xffcc80);
      this.api.burst('dust', e.x, e.y + e.radius, 8, 0xbcaaa4);
      this.api.shake(140, 0.005);
      this.anims.stunStars(e, 1600);
      const dmg = this.cfg.fallDamage ?? e.maxHp * 0.7;
      // fuera del paso de física: el daño de la caída puede eliminarla
      this.api.after(30, () => {
        if (e.dead) return;
        M().Body.setAngle(e.body, 0.42); // queda torcida
        this.api.damage(e, dmg / (e.vulnerability || 1), { type: 'mechanic', id: 'spiderFall' });
      });
    },
    onHit(other, vRel) {
      if (this.mode === 'fall') {
        if (!other || other.kind !== 'bird') this.land();
        return;
      }
      if (this.mode === 'hang' && other && other.kind === 'bird' && vRel > 1.5) this.swing = 30;
    },
    onDamage(amount, source) {
      const e = this.enemy;
      if (this.mode === 'ground') return isHit(source) ? amount * 1.3 : amount;
      if (this.mode === 'fall') return amount;
      if (source && source.type === 'explosion') {
        this.cut('explosion');
        return amount * 0.6;
      }
      if (!isHit(source)) return amount;
      if (amount >= 3) {
        e.bark('¡Corta el hilo!', '#FFD54F', 900, 24);
        sfx('enemy_clang', { minGap: 0.2, intensity: 0.5 });
      }
      return amount * (this.cfg.hangMult ?? 0.15);
    },
    onAimStart() {
      if (this.mode === 'hang') hintOnce(this, 'spiderbot', 'La araña mecánica cuelga de un hilo.\n¡Córtalo con el pájaro y se caerá!');
    },
    onTurnResolved() {
      const e = this.enemy;
      if (e.dead || e.frozen || this.mode !== 'hang' || !this.anchor) return null;
      this.turns++;
      if (this.turns % (this.cfg.every ?? 2) !== 0) return null;
      const to = this.pickAnchor();
      if (!to) return null;
      return turnAction(
        this,
        () => {
          if (this.mode !== 'hang' || e.dead) return;
          this.mode = 'move';
          this.mv = { stage: 0, k: 0, to, len0: this.anchor.len + Math.sin(this.ph) * this.amp() };
          sfx('ea_spider_reel');
        },
        2300,
      );
    },
    destroy() {
      if (this.g && this.g.scene) this.g.destroy();
      this.g = null;
      this.touch.clear();
    },
  },

  // ===================================================================== CABALLERO DE HIERRO
  frontShield: {
    spawn() {
      const e = this.enemy;
      const s = this.scene;
      this.dir = this.cfg.front === 'right' ? 1 : -1;
      if (this.dir > 0) e.sprite.setFlipX(true);
      this.guard = true;
      this.home = e.x;
      this.side = 1;
      this.nextPace = 4000 + Math.random() * 2500;
      PlaceholderFactory.ensure(s, 'fx_ea_guardarc');
      // arco brillante: enseña qué lado está protegido
      this.arc = s.add
        .image(e.x, e.y, 'fx_ea_guardarc')
        .setDepth(DEPTHS.enemies + 0.5)
        .setAlpha(0.7);
      this.arcScale = (e.radius * 2.5) / 128;
      this.arc.setScale(this.arcScale).setFlipX(this.dir > 0);
      e.attach(this.arc, { dx: this.dir * e.radius * 0.95, dy: 0, rotate: true });
    },
    update(t) {
      const e = this.enemy;
      if (this.arc && this.arc.scene) {
        const target = this.guard ? 0.55 + 0.2 * Math.sin(t * 0.005) : 0;
        this.arc.setAlpha(this.arc.alpha + (target - this.arc.alpha) * 0.2);
      }
      // ronda de guardia: un pasito a cada lado entre disparos
      if (!this.guard || e.isMoving || t < this.nextPace || !settled(this.scene)) return;
      if (!betweenShots(this.scene, this.api) || !e.isGrounded()) return;
      this.nextPace = t + 3600 + Math.random() * 2200;
      const sup = e.findSupport();
      if (!sup) return;
      const r = e.radius;
      const lo = sup.ground ? this.home - 40 : sup.minX + r * 0.9;
      const hi = sup.ground ? this.home + 40 : sup.maxX - r * 0.9;
      if (hi - lo < 16) return;
      this.side *= -1;
      const x = Phaser.Math.Clamp(this.home + this.side * (this.cfg.pace ?? 26), lo, hi);
      if (Math.abs(x - e.x) < 8 || !e.isSpotFree(x, e.y - 3, r * 0.9)) return;
      e.slideTo(x, { ms: 650 });
      this.anims.moveSquash(e, 0.1);
      sfx('ea_knight_step', { minGap: 0.2 });
      this.api.after(330, () => !e.dead && sfx('ea_knight_step', { minGap: 0.2 }));
    },
    onAimStart() {
      hintOnce(this, 'ironknight', 'El escudo del caballero para los golpes de frente.\n¡Dale por arriba o encadena 2 aciertos!');
    },
    onAnswer({ correct, streak }) {
      const e = this.enemy;
      const n = this.cfg.streak ?? 2;
      if (!correct || !this.guard || e.dead || !streak || streak % n !== 0) return;
      // cada 2 aciertos seguidos se queda embobado y baja el escudo durante ese disparo
      this.guard = false;
      e.scaleMul.y = 0.93;
      this.anims.stunStars(e, 2600);
      e.bark('¡Guardia baja!', '#FFD54F', 0, 26);
      sfx('ea_guard_down');
    },
    onTurnResolved() {
      const e = this.enemy;
      if (this.guard || e.dead) return null;
      this.guard = true;
      e.scaleMul.y = 1;
      this.anims.jumpUp(e, 12, 260);
      e.bark('¡En guardia!', '#ECEFF1', 0, 24);
      sfx('ea_guard_up', { minGap: 0.2 });
      return null;
    },
    onDamage(amount, source, point) {
      const e = this.enemy;
      if (!source) return amount;
      if (source.type === 'explosion') {
        if (amount >= 3) e.bark('¡Buum!', '#FFAB40');
        return amount * (this.cfg.explosionMult ?? 1.6);
      }
      if (!isHit(source)) return amount; // matemáticas, mecánicas, jefes
      // el empujón contra el suelo (choque sin entidad) no cuenta como «por detrás»: la armadura lo aguanta
      if (source.type === 'impact' && (!source.entity || source.entity.kind === 'ground')) return amount * (this.guard ? this.cfg.groundMult ?? 0.03 : 1);
      const back = this.cfg.backMult ?? 1.3;
      if (!this.guard || !point) return amount * back;
      const front = this.dir > 0 ? 0 : Math.PI;
      const a = Math.atan2(point.y - e.y, point.x - e.x) - e.body.angle;
      const diff = Math.abs(Phaser.Math.Angle.Wrap(a - front));
      if (diff <= (this.cfg.arc ?? 1.15)) {
        if (amount >= 3) {
          this.api.burst('spark', point.x, point.y, 12, 0xfff59d);
          sfx('ea_knight_block', { minGap: 0.15 });
          e.bark('¡Clang!', '#ECEFF1', 500);
          this.anims.shake(e, 240, 3);
          if (this.arc && this.arc.scene) {
            this.arc.setAlpha(1);
            this.scene.tweens.add({ targets: this.arc, scale: this.arcScale * 1.25, duration: 90, yoyo: true });
          }
        }
        return amount * (this.cfg.frontMult ?? 0.03);
      }
      if (amount >= 3) e.bark(point.y < e.y - e.radius * 0.4 ? '¡Por arriba!' : '¡Por detrás!', '#FFD54F', 900, 24);
      return amount * back;
    },
    destroy() {
      if (this.arc && this.arc.scene && !this.enemy.dead) this.arc.destroy();
      this.arc = null;
    },
  },

  // ===================================================================== TORTUGA BLINDADA
  shellGuard: {
    spawn() {
      const e = this.enemy;
      this.state = 'out'; // out | shell
      this.alert = true; // si está alerta se esconde cuando el pájaro se acerca
      this.tired = false; // tras esconderse, un disparo sin poder hacerlo
      this.hidThisShot = false;
      this.streak = 0;
      this.inShot = false;
      this.touch = new BirdTouch();
      this.baseTex = e.data.texture;
      this.shellTex = `${e.data.texture}_shell`;
      this.rest = e.body.restitution;
      PlaceholderFactory.ensure(this.scene, this.shellTex);
      this.tag = makeTag(this, '!', '#FF5A5F');
    },
    setTag() {
      if (!this.tag || !this.tag.scene) return;
      if (this.alert) this.tag.setText('!').setColor('#FF5A5F');
      else this.tag.setText(this.tired ? 'z z' : '?').setColor('#8BFF8B');
      this.scene.tweens.add({ targets: this.tag, scale: 1.5, duration: 140, yoyo: true });
    },
    onAnswer({ correct, streak }) {
      this.streak = correct ? streak || 0 : 0;
    },
    onAimStart() {
      const e = this.enemy;
      if (e.dead) return;
      // racha de 2 o más aciertos seguidos: la tortuga se despista y no se esconde
      const distracted = this.streak >= (this.cfg.streak ?? 2);
      this.alert = !this.tired && !distracted;
      this.setTag();
      if (this.alert) e.bark('¡Alerta!', '#FF8A80', 0, 24);
      else e.bark(this.tired ? '¡Qué sueño!' : '¿Eh? ¡Despistada!', '#B9F6CA', 0, 24);
      hintOnce(this, 'turtle', 'Con «!» la tortuga se esconde en su caparazón.\n¡Encadena 2 aciertos para despistarla!');
    },
    withdraw() {
      const e = this.enemy;
      if (this.state === 'shell' || e.dead) return;
      this.state = 'shell';
      this.hidThisShot = true;
      e.sprite.setTexture(this.shellTex);
      e.fitSprite();
      // clavada al suelo: el pájaro rebota y ella no sale despedida (vuelve a ser normal al asomarse)
      M().Body.setVelocity(e.body, { x: 0, y: 0 });
      M().Body.setStatic(e.body, true);
      e.body.restitution = 0.85;
      this.anims.moveSquash(e, 0.25);
      this.api.burst('spark', e.x, e.y, 6, 0xcfd8dc);
      sfx('ea_shell_in', { minGap: 0.15 });
      if (this.tag && this.tag.scene) this.tag.setVisible(false);
    },
    emerge() {
      const e = this.enemy;
      if (this.state !== 'shell' || e.dead) return;
      this.state = 'out';
      e.sprite.setTexture(this.baseTex);
      e.fitSprite();
      M().Body.setStatic(e.body, false);
      M().Sleeping.set(e.body, false);
      e.body.restitution = this.rest;
      this.anims.moveSquash(e, 0.2);
      sfx('ea_shell_out', { minGap: 0.15 });
      if (this.tag && this.tag.scene) this.tag.setVisible(true);
    },
    /** Ve venir al pájaro: se comprueba el tramo recorrido (un pájaro rápido no se le escapa) */
    onBirdUpdate(bird) {
      const e = this.enemy;
      if (this.state !== 'out' || !this.alert || e.dead) return;
      const R = (this.cfg.senseRadius ?? 250) + (bird.radius || 24);
      this.touch.step(bird, (x0, y0, x1, y1) => {
        if (this.state === 'out' && segDist(e.x, e.y, x0, y0, x1, y1) <= R) this.withdraw();
      });
    },
    onBirdFinished(bird) {
      this.touch.forget(bird);
    },
    onLaunch() {
      this.inShot = true;
    },
    /** Por si algo le llega antes de verlo (un bloque que cae, un pájaro rapidísimo): se esconde al instante */
    onHit(other, vRel) {
      if (this.state === 'out' && this.alert && this.inShot && vRel > 2) this.withdraw();
    },
    onDamage(amount, source) {
      if (this.state !== 'shell') return amount;
      const e = this.enemy;
      if (source && source.type === 'explosion') return amount * (this.cfg.explosionMult ?? 0.5);
      if (!isHit(source)) return amount;
      if (amount >= 3) {
        e.bark('¡Clonc!', '#CFD8DC', 500);
        sfx('ea_shell_bonk', { minGap: 0.15 });
        this.api.burst('spark', e.x, e.y - e.radius * 0.5, 8, 0xeceff1);
        this.anims.shake(e, 200, 2);
      }
      return 0;
    },
    onTurnResolved() {
      this.inShot = false;
      if (this.enemy.dead) return null;
      this.tired = this.hidThisShot;
      this.hidThisShot = false;
      this.emerge();
      return null;
    },
    destroy() {
      this.tag = null;
      this.touch.clear();
    },
  },

  // ===================================================================== GÓLEM DE CRISTAL
  regrow: {
    spawn() {
      this.max = this.cfg.chunks ?? 3;
      this.crystals = [];
      this.hitThisTurn = false;
      this.turnLost = 0;
      PlaceholderFactory.ensure(this.scene, 'fx_crystal');
      this.lit = 0;
      for (let i = 0; i < this.max; i++) this.addCrystal();
    },
    /** Trozos que le corresponden por su vida (1 por cada cuarto que conserva por encima del último) */
    wanted() {
      const e = this.enemy;
      const ratio = e.hp / e.maxHp;
      return Math.max(0, Math.min(this.max, Math.ceil(ratio * (this.max + 1)) - 1));
    },
    /** Marcador de «vida de cristal»: una fila de cristales sobre la cabeza (apagados = trozos perdidos) */
    addCrystal() {
      const e = this.enemy;
      const img = this.scene.add.image(e.x, e.y, 'fx_crystal').setDepth(DEPTHS.floatText - 2);
      img.baseK = 34 / Math.max(1, img.width, img.height);
      img.setScale(img.baseK);
      const i = this.crystals.length;
      e.attach(img, { dx: (i - (this.max - 1) / 2) * 34, dy: -e.radius * 1.75, follow: 'body' });
      this.crystals.push(img);
      this.lit = this.crystals.length;
      return img;
    },
    setLit(n) {
      const e = this.enemy;
      const s = this.scene;
      while (this.lit > n) {
        // pierde un trozo: salta en esquirlas y su cristal se apaga
        const img = this.crystals[--this.lit];
        img.setTint(0x37474f).setAlpha(0.45);
        s.tweens.add({ targets: img, scale: img.baseK * 0.7, duration: 160 });
        const side = this.lit % 2 ? 1 : -1;
        this.api.burst('shard_glass', e.x + side * e.radius * 0.8, e.y - e.radius * 0.5, 10, 0x80deea);
        this.api.burst('spark', e.x + side * e.radius * 0.8, e.y - e.radius * 0.5, 6, 0xe0f7fa);
        sfx('ea_crystal_break', { minGap: 0.08 });
      }
      while (this.lit < n) {
        const img = this.crystals[this.lit++];
        img.clearTint().setAlpha(1).setScale(img.baseK * 0.2);
        s.tweens.add({ targets: img, scale: img.baseK, duration: 380, ease: 'Back.easeOut' });
        this.api.burst('spark', img.x, img.y, 6, 0x80deea);
      }
    },
    update() {
      const e = this.enemy;
      const want = this.wanted();
      if (want !== this.lit) {
        if (want < this.lit && !this.barked) {
          this.barked = true;
          e.bark('¡Remátalo o se regenera!', '#80DEEA', 0, 24);
        }
        this.setLit(want);
      }
      // cuanto más roto, más pequeño
      const k = 1 - 0.05 * (this.max - this.lit);
      e.scaleMul.x += (k - e.scaleMul.x) * 0.15;
      e.scaleMul.y += (k - e.scaleMul.y) * 0.15;
    },
    onAimStart() {
      hintOnce(this, 'crystalgolem', 'El gólem de cristal se regenera si pasa un turno sin recibir golpes.\n¡No lo dejes descansar!');
    },
    onDamage(amount, source) {
      // es duro: en un mismo turno nunca pierde más de la mitad de su vida (2 trozos)
      if (source && (isHit(source) || source.type === 'explosion')) {
        const left = this.enemy.maxHp * (this.cfg.maxPerTurn ?? 0.5) - this.turnLost;
        amount = Math.max(0, Math.min(amount, left));
        this.turnLost += amount;
      }
      if (amount >= 0.8) this.hitThisTurn = true;
      return amount;
    },
    onTurnResolved() {
      const e = this.enemy;
      const hit = this.hitThisTurn;
      this.hitThisTurn = false;
      this.turnLost = 0;
      if (e.dead || e.frozen || hit || e.hp >= e.maxHp - 0.5) return null;
      return turnAction(
        this,
        () => {
          const got = e.heal(e.maxHp * (this.cfg.regen ?? 0.25));
          if (got <= 0) return;
          this.anims.cast(e, 0x4dd0e1, 700);
          this.anims.pulse(this.scene, e.x, e.y, e.radius * 2.2, 0x4dd0e1, 600);
          this.api.floatText(e.x, e.y - e.radius - 30, '¡Se regenera!', { color: '#80DEEA', size: 30 });
          sfx('ea_crystal_grow', { minGap: 0.2 });
        },
        1250,
      );
    },
    onDeath() {
      const e = this.enemy;
      this.api.burst('shard_glass', e.x, e.y, 16, 0x80deea);
      sfx('ea_crystal_break');
    },
    destroy() {
      this.crystals = []; // son adornos del enemigo: se van con él
    },
  },

  // ===================================================================== GUARDIÁN DE ESCUDO
  domeGuard: {
    spawn() {
      const e = this.enemy;
      const s = this.scene;
      this.R = this.cfg.radius ?? 190;
      this.on = false;
      this.ready = false;
      this.level = 0; // 0 apagada … 1 encendida (para el dibujo)
      this.protected = new Map(); // enemigo → filtro de daño
      this.nextScan = 0;
      PlaceholderFactory.ensure(s, 'fx_ea_dome');
      this.dome = s.add
        .image(e.x, e.y, 'fx_ea_dome')
        .setDepth(DEPTHS.enemies + 3)
        .setAlpha(0);
      this.domeScale = (this.R * 2) / 256;
      this.dome.setScale(this.domeScale * 0.2);
    },
    makeFilter() {
      return (amount, source, point, target) => {
        if (!this.on || this.enemy.dead || !source) return amount;
        if (source.type === 'explosion') return amount * (this.cfg.explosionMult ?? 0.5);
        if (!isHit(source)) return amount;
        if (amount >= 3) {
          target.bark('¡Protegido!', '#81D4FA', 600, 24);
          sfx('ea_dome_hit', { minGap: 0.12 });
          const p = point || target;
          this.api.burst('spark', p.x, p.y, 8, 0x81d4fa);
          this.anims.pulse(this.scene, target.x, target.y, target.radius * 1.6, 0x4fc3f7, 350);
          if (this.dome && this.dome.scene) this.dome.setAlpha(1);
        }
        return 0;
      };
    },
    scan() {
      const e = this.enemy;
      const inside = new Set(this.api.enemiesInRadius(e.x, e.y, this.R).filter((o) => o !== e && o.kind === 'enemy'));
      for (const [o, f] of this.protected) {
        if (inside.has(o) && !o.dead) continue;
        if (o.damageFilters) o.damageFilters = o.damageFilters.filter((x) => x !== f);
        this.protected.delete(o);
      }
      for (const o of inside) {
        if (this.protected.has(o)) continue;
        const f = this.makeFilter();
        if (!o.damageFilters) o.damageFilters = [];
        o.damageFilters.push(f);
        this.protected.set(o, f);
      }
    },
    clearAll() {
      for (const [o, f] of this.protected) if (o.damageFilters) o.damageFilters = o.damageFilters.filter((x) => x !== f);
      this.protected.clear();
    },
    setOn(on, quiet = false) {
      const e = this.enemy;
      if (this.on === on || e.dead) return;
      this.on = on;
      if (on) {
        this.anims.cast(e, 0x4fc3f7, 600);
        this.anims.jumpUp(e, 14, 300);
        if (!quiet) sfx('ea_dome_on', { minGap: 0.2 });
      } else {
        this.api.burst('spark', e.x, e.y - e.radius, 10, 0x81d4fa);
        e.bark('¡Cúpula apagada!', '#81D4FA', 0, 26);
        sfx('ea_dome_off', { minGap: 0.2 });
      }
    },
    update(t, dt) {
      const e = this.enemy;
      if (!this.ready) {
        if (!settled(this.scene)) return;
        this.ready = true;
        this.setOn(true, (this.scene.physTime || 0) < 2600);
      }
      if (t >= this.nextScan) {
        this.nextScan = t + 200;
        this.scan();
      }
      // dibujo: aparece/desaparece suave y late despacio
      this.level += ((this.on ? 1 : 0) - this.level) * Math.min(1, dt * 0.008);
      const d = this.dome;
      if (!d || !d.scene) return;
      d.setPosition(e.x, e.y);
      d.setScale(this.domeScale * (0.2 + 0.8 * this.level) * (1 + Math.sin(t * 0.004) * 0.015));
      const target = this.level * (0.62 + 0.1 * Math.sin(t * 0.004));
      d.setAlpha(d.alpha + (target - d.alpha) * 0.12);
      // la cúpula no se dibuja por debajo del suelo
      const top = d.y - 128 * d.scaleY;
      d.setCrop(0, 0, 256, Phaser.Math.Clamp((GROUND_Y + 6 - top) / d.scaleY, 1, 256));
    },
    onAimStart() {
      if (this.on) hintOnce(this, 'shieldguard', 'La cúpula azul protege a los enemigos de dentro.\n¡Vence al guardián o encadena 2 aciertos para apagarla!');
    },
    onAnswer({ correct, streak }) {
      const n = this.cfg.streak ?? 2;
      if (correct && this.on && streak && streak % n === 0) this.setOn(false); // cada 2 aciertos seguidos
    },
    onTurnResolved() {
      if (!this.enemy.dead && this.ready && !this.on) this.setOn(true);
      return null;
    },
    onDeath() {
      const e = this.enemy;
      this.on = false;
      this.clearAll();
      this.api.burst('spark', e.x, e.y, 18, 0x81d4fa);
      sfx('ea_dome_off');
      const d = this.dome;
      this.dome = null;
      if (d && d.scene) this.scene.tweens.add({ targets: d, scale: d.scale * 1.2, alpha: 0, duration: 320, onComplete: () => d.destroy() });
    },
    destroy() {
      this.on = false;
      this.clearAll();
      if (this.dome && this.dome.scene) this.dome.destroy();
      this.dome = null;
    },
  },
};
