// Comportamientos de los enemigos del MUNDO 10 «El Reino de los Dragones» (4.0). Dueño: agente `world10`.
// Formato y ganchos: entities/behaviors/index.js (spawn, update, onDamage, onHit, onDeath, destroy + ganchos del bus).
// `this` = instancia: this.enemy, this.scene, this.api (scene.api), this.cfg (parámetros), this.anims.
//
// Ids (configurables con {id, ...cfg} en el tipo o en la entrada del nivel):
//   w10Dragonling  tose una NUBE DE HUMO delante de él cada 2 turnos: frena al primer pájaro que la cruza   cfg {every=2, reach=120, radius=70, slow=0.55}
//   w10Armor       armadura: a cada golpe le resta `armor` de daño (los flojos no hacen nada); un golpe fuerte
//                  arranca una placa, una explosión o el CALOR las quitan todas                          cfg {armor=30, plates=2}
//   w10Knight      PARA con la espada el primer pájaro de cada turno; después queda desequilibrado (×1,5)
//                  hasta el final del turno siguiente                                                     cfg {mult=1.5}
//   w10Fly         vuela en círculos sin parar; ACERTAR A LA PRIMERA lo marea y se queda quieto ese turno  cfg {rx=85, ry=46, period=5200}
//   w10Salamander  al recibir un golpe (o calor) se enciende, CORRE hacia su compañero más cercano y explota;
//                  si la vences de un golpe, explota donde está                                           cfg {radius=135, damage=85, run=240, fuseMs=1150}
//   w10LavaGuard   un turno es LAVA blanda (casi no le duelen los golpes) y al siguiente ROCA fría (se agrieta);
//                  el pájaro de hielo lo enfría dos turnos y el fuego lo vuelve a calentar                 cfg {hot=0.3, cold=1.3, startHot=true}
//
// Reglas (8-9 años): todo se avisa (humo, placas, espada en alto, órbita dibujada, mecha, brillo de lava), ningún
// enemigo elimina pájaros ni hace perder la partida, y cada uno tiene al menos dos formas de vencerlo.

import AudioManager from '../../core/AudioManager.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import { DEPTHS } from '../../config/constants.js';
import { helpers } from './general.js';
import { onHeat, heatAt } from '../../systems/mechanics/v4w10.js';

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
/** Pista de la primera vez (una por tipo y partida, aunque haya varios enemigos iguales) */
const hintOnce = (beh, key, text) => {
  const s = beh.scene;
  if (!s.__w10hints || s.__w10hints.sys !== s.systems) s.__w10hints = { sys: s.systems, seen: {} };
  if (s.__w10hints.seen[key]) return;
  s.__w10hints.seen[key] = true;
  beh.api.hint(beh.cfg.hint || text);
};
const say = (beh, key, text, color, gap = 1400) => {
  const t = beh.api.time;
  if (t < (beh[key] || 0)) return;
  beh[key] = t + gap;
  beh.enemy.bark(text, color, 0, 24);
};
const near = (e, ev, extra = 0) => Math.hypot(e.x - ev.x, e.y - ev.y) <= ev.radius + e.radius + extra;

export default {
  // ===================================================================== DRAGÓN JOVEN
  w10Dragonling: {
    spawn() {
      this.turns = this.cfg.firstTurn ?? 1; // la primera tos llega pronto: así se aprende la regla
      this.cloud = null;
      this.nextPuff = 0;
      hintOnce(this, 'dragonling', '¡El dragón joven tose nubes de humo! El humo frena al primer pájaro que lo cruza: pasa por encima o despéjalo');
    },
    mouth() {
      const e = this.enemy;
      return { x: e.x - e.radius * 0.95, y: e.y - e.radius * 0.3 };
    },
    update(t) {
      const e = this.enemy;
      // cola y cabeza que se mecen; resopla humo de vez en cuando (reposo)
      if (!e.isMoving && e.body.speed < 0.4) e.sprite.rotation += Math.sin(t * 0.0034 + e.breathPhase) * 0.06;
      if (t > this.nextPuff && e.visualAlpha !== 0) {
        this.nextPuff = t + 2600 + Math.random() * 1500;
        const m = this.mouth();
        this.api.burst('dust', m.x, m.y, 2, 0xcfd8dc);
      }
      const c = this.cloud;
      if (c) {
        c.imgs.forEach((im, i) => {
          if (!alive(im)) return;
          const k = 1 + 0.08 * Math.sin(t * 0.003 + i * 2.1);
          im.setScale(c.base[i] * k);
          im.x = c.x + c.off[i].x + Math.sin(t * 0.0016 + i) * 5;
          im.y = c.y + c.off[i].y + Math.cos(t * 0.0021 + i) * 4;
        });
      }
    },
    makeCloud() {
      const e = this.enemy;
      const s = this.scene;
      const r = this.cfg.radius ?? 70;
      const x = e.x - e.radius - (this.cfg.reach ?? 120);
      const y = e.y - e.radius * 0.4;
      const off = [{ x: -r * 0.4, y: 6 }, { x: r * 0.35, y: -8 }, { x: 0, y: -r * 0.42 }];
      const imgs = off.map((o) => img(s, 'fx4_smoke', x + o.x, y + o.y, DEPTHS.fx - 0.4).setAlpha(0));
      const base = imgs.map((im, i) => ((r * (1.5 - i * 0.14)) / im.width));
      imgs.forEach((im, i) => {
        im.setScale(base[i] * 0.3);
        s.tweens.add({ targets: im, alpha: 0.82, duration: 380, delay: i * 90 });
      });
      this.cloud = { x, y, r, imgs, base, off, turnsLeft: 2 };
    },
    clearCloud(byBird = false) {
      const c = this.cloud;
      if (!c) return;
      this.cloud = null;
      for (const im of c.imgs) {
        if (!alive(im)) continue;
        this.scene.tweens.add({ targets: im, alpha: 0, duration: byBird ? 220 : 500, onComplete: () => im.destroy() });
      }
      if (byBird) this.api.burst('dust', c.x, c.y, 12, 0x9e9e9e);
    },
    onBirdUpdate(bird) {
      const c = this.cloud;
      if (!c || !bird || bird.state !== 'flying' || !bird.body) return;
      if (Math.hypot(bird.x - c.x, bird.y - c.y) > c.r + (bird.radius || 20) * 0.5) return;
      bird.slow(this.cfg.slow ?? 0.55, 700);
      sfx('w10_cough', { minGap: 0.2 });
      this.api.floatText(bird.x, bird.y - 44, '¡Cof, cof! ¡Humo!', { color: '#CFD8DC', size: 28 });
      this.clearCloud(true);
    },
    onTurnResolved() {
      const e = this.enemy;
      if (e.dead || e.frozen || e.stunned) return null;
      if (this.cloud) {
        if (--this.cloud.turnsLeft <= 0) this.clearCloud();
        return null;
      }
      this.turns++;
      if (this.turns % (this.cfg.every ?? 2)) return null;
      return turnAction(
        this,
        () => {
          this.anims.lunge(e, -1, 14, 150);
          sfx('w10_cough');
          e.bark('¡Cof, cof!', '#CFD8DC', 0, 26);
          const m = this.mouth();
          this.api.burst('dust', m.x - 10, m.y, 10, 0x9e9e9e);
          this.makeCloud();
        },
        1150,
      );
    },
    onDamage(amount) {
      if (amount > 3) sfx('w10_dragon_hit', { minGap: 0.2 });
      return amount;
    },
    onDeath() {
      const e = this.enemy;
      this.clearCloud();
      this.api.burst('dust', e.x, e.y, 10, 0x9ccc65);
      sfx('w10_dragon_down');
    },
    qa() {
      return { cloud: this.cloud ? { x: Math.round(this.cloud.x), y: Math.round(this.cloud.y), r: this.cloud.r } : null, turns: this.turns };
    },
    destroy() {
      const c = this.cloud;
      this.cloud = null;
      if (c) c.imgs.forEach(kill);
    },
  },

  // ===================================================================== DRAGÓN BLINDADO
  w10Armor: {
    spawn() {
      const e = this.enemy;
      this.total = Math.max(1, this.cfg.plates ?? 2);
      this.plates = this.total;
      this.lastStrip = -1e9;
      this.pips = [];
      for (let i = 0; i < this.total; i++) {
        const p = img(this.scene, 'fx_w10_plate', e.x, e.y, DEPTHS.enemies + 0.3).setScale(0.5);
        e.attach(p, { dx: (i - (this.total - 1) / 2) * 24, dy: -e.radius * 1.5, follow: 'sprite' });
        this.pips.push(p);
      }
      this.offHeat = onHeat(this.scene, (ev) => {
        if (!e.dead && this.plates > 0 && near(e, ev)) this.melt();
      });
      hintOnce(this, 'armor', '¡Dragón blindado! Los golpes flojos rebotan en su armadura: dale muy fuerte, con algo pesado… o con fuego');
    },
    refresh() {
      this.pips.forEach((p, i) => alive(p) && p.setAlpha(i < this.plates ? 1 : 0.2).setTint(i < this.plates ? 0xffffff : 0x555555));
    },
    strip(n, text, color = '#CFD8DC') {
      const e = this.enemy;
      if (this.plates <= 0) return;
      this.plates = Math.max(0, this.plates - n);
      this.lastStrip = this.api.time;
      this.refresh();
      sfx('w10_armor_break', { minGap: 0.1 });
      this.api.burst('shard_stone', e.x, e.y - e.radius * 0.3, 8, 0xb0bec5);
      this.api.burst('spark', e.x, e.y, 8, 0xffffff);
      this.anims.shake(e, 320, 4);
      this.api.floatText(e.x, e.y - e.radius - 48, this.plates ? text : '¡Sin armadura!', { color: this.plates ? color : '#FFE082', size: 28 });
      if (!this.plates) {
        e.scaleMul.x = 0.93;
        e.scaleMul.y = 0.93;
        if (alive(e.sprite)) e.sprite.setTint(0xffd0b0);
        e.variantTint = e.variantTint ?? 0xffd0b0;
      }
    },
    /** El calor pone la armadura al rojo y se le cae entera */
    melt() {
      const e = this.enemy;
      this.api.burst('fire', e.x, e.y, 8);
      this.strip(this.plates, '', '#FF8A65');
      e.bark('¡Quema, quema!', '#FF8A65', 0, 26);
    },
    update(t) {
      const e = this.enemy;
      // pisotón pesado y cabeceo (reposo)
      if (e.body.speed < 0.4 && !e.isMoving) {
        const k = ((t + e.breathPhase * 500) % 2800) / 420;
        if (k < 1) e.animOffsetY = -Math.sin(k * Math.PI) * 4;
        else e.animOffsetY = 0;
        e.sprite.rotation += Math.sin(t * 0.0017 + e.breathPhase) * 0.025;
      }
    },
    onDamage(amount, source) {
      const e = this.enemy;
      if (this.plates <= 0) {
        if (amount > 3) sfx('w10_dragon_hit', { minGap: 0.2 });
        return amount * 1.15;
      }
      if (!source || amount < 2) return amount < 2 ? 0 : amount;
      if (source.type === 'math' || source.type === 'reflect') return amount;
      if (source.type === 'explosion' && amount >= 8) {
        this.strip(this.plates, '');
        return amount;
      }
      // todos los contactos del mismo choque cuentan como un golpe
      if (this.api.time - this.lastStrip < 320) return amount * 0.5;
      const left = amount - (this.cfg.armor ?? 30);
      if (left <= 0) {
        sfx('w10_clang', { minGap: 0.15 });
        this.api.burst('spark', e.x - e.radius * 0.5, e.y - e.radius * 0.2, 5, 0xffffff);
        say(this, 'saidArmor', '¡Clonc! Más fuerte', '#CFD8DC');
        return 0;
      }
      this.strip(1, this.plates - 1 === 1 ? '¡Queda 1 placa!' : '¡Placa fuera!');
      return left;
    },
    onDeath() {
      const e = this.enemy;
      this.api.burst('shard_stone', e.x, e.y, 12, 0xb0bec5);
      sfx('w10_armor_down');
    },
    qa() {
      return { plates: this.plates };
    },
    destroy() {
      if (this.offHeat) this.offHeat();
      (this.pips || []).forEach(kill);
      this.pips = [];
    },
  },

  // ===================================================================== CABALLERO DE FUEGO
  w10Knight: {
    spawn() {
      const e = this.enemy;
      this.turn = 1;
      this.parriedTurn = -10;
      this.parryAt = -1e9;
      this.flash = 0;
      this.g = this.scene.add.graphics().setDepth(DEPTHS.enemies + 0.3);
      // la llama del penacho (reposo): un resplandor que parpadea
      this.plume = img(this.scene, 'fx_flash', e.x, e.y, DEPTHS.enemies + 0.2).setBlendMode('ADD').setTint(0xff8a30).setScale(0.3).setAlpha(0.5);
      e.attach(this.plume, { dx: -e.radius * 0.55, dy: -e.radius * 1.05, follow: 'sprite' });
      hintOnce(this, 'knight', '¡El caballero de fuego para con su espada el primer pájaro! Después se tambalea: remátalo en el turno siguiente');
    },
    ready() {
      const e = this.enemy;
      return !e.dead && !e.frozen && !e.stunned && this.turn > this.parriedTurn + 1;
    },
    staggered() {
      return !this.enemy.dead && this.parriedTurn >= 0 && this.turn <= this.parriedTurn + 1 && this.api.time - this.parryAt > 320;
    },
    onAimStart(bird, turn) {
      const was = this.ready();
      this.turn = turn;
      if (!was && this.ready()) {
        sfx('w10_sword', { intensity: 0.5, minGap: 0.2 });
        this.enemy.bark('¡En guardia!', '#FFAB40', 0, 24);
      }
    },
    onDamage(amount, source) {
      const e = this.enemy;
      const now = this.api.time;
      // el mismo choque que acaba de parar (el pájaro y el empujón contra el suelo o los bloques): nada
      if (now - this.parryAt < 320 && (!source || source.type !== 'explosion')) return 0;
      if (!source || source.type !== 'bird' || amount < 2) {
        if (amount > 3) sfx('w10_knight_hit', { minGap: 0.2 });
        return amount;
      }
      if (this.ready()) {
        this.parriedTurn = this.turn;
        this.parryAt = now;
        this.flash = 1;
        sfx('w10_sword');
        this.api.burst('spark', e.x - e.radius, e.y - e.radius * 0.2, 14, 0xffc107);
        this.api.burst('fire', e.x - e.radius, e.y - e.radius * 0.2, 5);
        this.api.floatText(e.x, e.y - e.radius - 50, '¡Parada!', { color: '#FFAB40', size: 34 });
        this.anims.lunge(e, -1, 20, 130);
        // el pájaro sale rebotado hacia atrás (sin daño)
        const b = source.entity;
        if (b && b.body && b.state === 'flying') {
          const v = b.body.velocity;
          this.api.defer(() => b.body && M().Body.setVelocity(b.body, { x: -Math.abs(v.x) * 0.45 - 3, y: Math.min(v.y, 0) * 0.3 - 5 }));
        }
        this.api.after(380, () => !e.dead && e.bark('¡Uf… me tambaleo!', '#FFE082', 0, 24));
        return 0;
      }
      if (this.staggered()) {
        say(this, 'saidStag', '¡Desequilibrado!', '#FFE082', 1200);
        sfx('w10_knight_hit', { minGap: 0.2 });
        return amount * (this.cfg.mult ?? 1.5);
      }
      return amount;
    },
    update(t, dt) {
      const e = this.enemy;
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      this.flash = Math.max(0, this.flash - dt / 350);
      if (alive(this.plume)) this.plume.setAlpha(0.4 + 0.2 * Math.sin(t * 0.013 + e.breathPhase) + (Math.random() < 0.04 ? 0.2 : 0));
      if (e.visualAlpha === 0) return;
      const stag = this.staggered();
      // desequilibrado: se tambalea; en guardia: firme, con la espada en alto
      if (stag && e.body.speed < 0.4) e.sprite.rotation += Math.sin(t * 0.012) * 0.16;
      else if (e.body.speed < 0.4) e.animOffsetX = -Math.max(0, Math.sin(t * 0.002 + e.breathPhase)) * 2.5;
      if (!this.ready()) return;
      // arco de la espada ardiente por delante (aviso: «este turno paro el primer golpe»)
      const r = e.radius * 1.28;
      const p = 0.5 + 0.5 * Math.sin(t * 0.008);
      const a0 = Phaser.Math.DegToRad(140);
      const a1 = Phaser.Math.DegToRad(250);
      g.lineStyle(12, 0x5d1f00, 0.7).beginPath().arc(e.x, e.y, r, a0, a1).strokePath();
      g.lineStyle(7, this.flash > 0 ? 0xffffff : 0xff8a30, 0.6 + 0.3 * p).beginPath().arc(e.x, e.y, r, a0, a1).strokePath();
      g.lineStyle(3, 0xffe082, 0.8).beginPath().arc(e.x, e.y, r - 3, a0 + 0.1, a1 - 0.1).strokePath();
      if (t > (this.nextSpark || 0)) {
        this.nextSpark = t + 340;
        const a = Phaser.Math.Linear(a0, a1, Math.random());
        this.api.burst('spark', e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, 1, 0xffc107);
      }
    },
    onDeath() {
      const e = this.enemy;
      this.api.burst('spark', e.x, e.y, 12, 0xff8a30);
      this.api.burst('fire', e.x, e.y - e.radius, 6);
      sfx('w10_knight_down');
    },
    qa() {
      return { ready: this.ready(), staggered: this.staggered(), turn: this.turn };
    },
    destroy() {
      kill(this.g);
      kill(this.plume);
      this.g = this.plume = null;
    },
  },

  // ===================================================================== DRAGÓN VOLADOR
  w10Fly: {
    spawn() {
      const e = this.enemy;
      e.body.ignoreGravity = true;
      this.home = { x: e.x, y: e.y };
      this.rx = this.cfg.rx ?? 85;
      this.ry = this.cfg.ry ?? 46;
      this.period = this.cfg.period ?? 5200;
      this.ph = this.cfg.phase ?? Math.PI; // empieza en el lado del tirachinas
      this.dazed = false;
      this.missed = false;
      this.g = this.scene.add.graphics().setDepth(DEPTHS.enemies - 0.6);
      this.place();
      hintOnce(this, 'fly', '¡El dragón volador no para de dar vueltas! Acierta a la primera y se quedará quieto, mareado, ese turno');
    },
    pos(ph = this.ph) {
      return { x: this.home.x + Math.cos(ph) * this.rx, y: this.home.y + Math.sin(ph) * this.ry };
    },
    place(t = 0) {
      const e = this.enemy;
      const b = e.body;
      const p = this.pos();
      const y = p.y + (this.dazed ? Math.sin(t * 0.004) * 5 : 0);
      if (b.isSleeping) M().Sleeping.set(b, false);
      M().Body.setPosition(b, { x: p.x, y });
      M().Body.setVelocity(b, { x: 0, y: 0 });
      M().Body.setAngle(b, 0);
    },
    /** Solo cuenta acertar A LA PRIMERA: tras un fallo la pregunta se repite, y ese acierto ya no lo marea */
    onAnswer({ correct }) {
      const e = this.enemy;
      if (!correct) {
        this.missed = true;
        return;
      }
      if (e.dead || this.dazed || this.missed) return;
      this.dazed = true;
      sfx('w10_daze', { minGap: 0.2 });
      this.anims.stunStars(e, 2600);
      e.bark('¡Uy, qué mareo!', '#FFF59D', 0, 26);
    },
    onTurnResolved() {
      this.dazed = false;
      this.missed = false;
      return null;
    },
    update(t, dt) {
      const e = this.enemy;
      const g = this.g;
      if (alive(g)) g.clear();
      if (!this.dazed) {
        const before = this.ph;
        this.ph += (dt / this.period) * Math.PI * 2;
        // mira hacia donde vuela (el arte mira a la izquierda)
        const dx = Math.cos(this.ph) - Math.cos(before);
        if (Math.abs(dx) > 1e-5 && alive(e.sprite)) e.sprite.setFlipX(dx > 0);
        if (t > (this.nextFlap || 0)) {
          this.nextFlap = t + 900;
          sfx('w10_flap', { intensity: 0.25, minGap: 0.5 });
        }
      }
      this.place(t);
      // aleteo
      const w = Math.sin(t * (this.dazed ? 0.02 : 0.013) + e.breathPhase);
      e.scaleMul.x = 1 + w * 0.05;
      e.scaleMul.y = 1 - w * 0.09;
      // la órbita, punteada, mientras apuntas (para adelantarse a él)
      if (alive(g) && !this.dazed && e.visualAlpha !== 0 && ['AIM', 'QUESTION'].includes(this.scene.state)) {
        const n = 22;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const d = (((a - this.ph) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          g.fillStyle(0xffffff, 0.18 + 0.4 * (1 - d / (Math.PI * 2)));
          g.fillCircle(this.home.x + Math.cos(a) * this.rx, this.home.y + Math.sin(a) * this.ry, 3);
        }
      }
    },
    onDamage(amount) {
      if (amount > 3) sfx('w10_dragon_hit', { minGap: 0.2 });
      return amount;
    },
    onDeath() {
      const e = this.enemy;
      this.api.burst('feather', e.x, e.y, 8, 0x7e8ad8);
      sfx('w10_dragon_down');
    },
    qa() {
      return { dazed: this.dazed, ph: this.ph, home: this.home };
    },
    destroy() {
      kill(this.g);
      this.g = null;
    },
  },

  // ===================================================================== SALAMANDRA EXPLOSIVA
  w10Salamander: {
    spawn() {
      const e = this.enemy;
      this.lit = false;
      this.exploded = false;
      this.nextSpark = 0;
      this.offHeat = onHeat(this.scene, (ev) => {
        if (!e.dead && !this.lit && ev.src !== e && near(e, ev, 10)) this.light();
      });
      hintOnce(this, 'salamander', '¡Salamandra explosiva! Con un golpe flojo se enciende, corre hacia su compañero más cercano… ¡y explota!');
    },
    fuse() {
      const e = this.enemy;
      return { x: e.x - e.radius * 0.85, y: e.y - e.radius * 0.95 };
    },
    update(t) {
      const e = this.enemy;
      if (t > this.nextSpark) {
        this.nextSpark = t + (this.lit ? 80 : 460);
        const f = this.fuse();
        this.api.burst('spark', f.x, f.y, this.lit ? 3 : 1, 0xffc107);
      }
      // se relame y menea la cola (reposo); encendida: tiembla y se pone al rojo
      if (this.lit) {
        if (alive(e.sprite)) e.sprite.setTint(Math.sin(t * 0.04) > 0 ? 0xff7a5a : 0xffffff);
      } else if (!e.isMoving && e.body.speed < 0.4) e.sprite.rotation += Math.sin(t * 0.004 + e.breathPhase) * 0.05;
    },
    onDamage(amount) {
      const e = this.enemy;
      if (!this.lit && amount >= (this.cfg.fuseAt ?? 4) && amount < e.hp) this.light();
      return amount;
    },
    /** Compañero más cercano al que pueda llegar andando */
    buddy() {
      const e = this.enemy;
      const R = this.cfg.run ?? 240;
      return (
        this.api
          .enemies()
          .filter((o) => o !== e && o.kind !== 'boss' && !o.body.ignoreGravity && Math.abs(o.x - e.x) <= R && Math.abs(o.y - e.y) < 90)
          .sort((a, b) => Math.abs(a.x - e.x) - Math.abs(b.x - e.x))[0] || null
      );
    },
    light() {
      const e = this.enemy;
      if (this.lit || e.dead) return;
      this.lit = true;
      sfx('w10_fuse');
      e.bark('¡Ay, que me enciendo!', '#FF8A65', 0, 26);
      const ms = this.cfg.fuseMs ?? 1150;
      // corre hacia su compañero (por su apoyo, hasta donde haya sitio)
      const o = this.buddy();
      const sup = e.findSupport();
      if (o && sup && e.isGrounded()) {
        const d = Math.sign(o.x - e.x) || 1;
        let x = o.x - d * (o.radius + e.radius + 3);
        if (!sup.ground) x = Phaser.Math.Clamp(x, sup.minX + e.radius * 0.7, sup.maxX - e.radius * 0.7);
        // se para antes si hay algo en medio
        const n = Math.max(1, Math.ceil(Math.abs(x - e.x) / (e.radius * 0.6)));
        let ok = e.x;
        for (let k = 1; k <= n; k++) {
          const px = e.x + ((x - e.x) * k) / n;
          if (!e.isSpotFree(px, e.y - 5, e.radius * 0.8)) break;
          ok = px;
        }
        if (Math.abs(ok - e.x) > 12) {
          if (alive(e.sprite)) e.sprite.setFlipX(d > 0);
          e.slideTo(ok, { ms: Math.min(ms - 250, 300 + Math.abs(ok - e.x) * 3) });
          this.api.burst('dust', e.x, e.y + e.radius * 0.9, 5, 0xffab91);
        }
      } else this.anims.shake(e, ms, 3);
      this.api.after(ms, () => {
        if (e.dead || !this.scene.destruction) return;
        this.scene.destruction.killEnemy(e);
      });
    },
    onDeath() {
      if (this.exploded) return;
      this.exploded = true;
      const e = this.enemy;
      const { api, cfg, scene } = this;
      const x = e.x;
      const y = e.y;
      api.after(70, () => {
        if (!scene.sys.isActive()) return;
        sfx('w10_boom', { minGap: 0.05 });
        const radius = cfg.radius ?? 135;
        api.explode(x, y, { radius, force: 20, damage: cfg.damage ?? 85, source: 'salamander', tint: 0xff8a30 });
        heatAt(scene, x, y, radius * 0.9, 1, e);
        api.floatText(x, y - 60, '¡BUM!', { color: '#FF8A65', size: 36 });
      });
    },
    qa() {
      return { lit: this.lit };
    },
    destroy() {
      if (this.offHeat) this.offHeat();
    },
  },

  // ===================================================================== GUARDIÁN DE LAVA
  w10LavaGuard: {
    spawn() {
      const e = this.enemy;
      this.hot = this.cfg.startHot ?? true;
      this.turn = 1;
      this.coolUntil = -1;
      this.reheated = -1;
      this.glow = img(this.scene, 'fx_flash', e.x, e.y, DEPTHS.enemies - 0.3).setBlendMode('ADD').setTint(0xff6a1a).setScale((e.radius * 3.4) / 128).setAlpha(0);
      e.attach(this.glow, { dx: 0, dy: 0, follow: 'sprite' });
      this.offHeat = onHeat(this.scene, (ev) => {
        if (e.dead || this.hot || !near(e, ev)) return;
        this.setHot(true, '¡El fuego lo recalienta!');
        this.reheated = this.turn;
      });
      this.look(true);
      hintOnce(this, 'lavaguard', '¡Guardián de lava! Cuando brilla casi no le duelen los golpes. Al turno siguiente se enfría: ¡ese es el momento!');
    },
    look(silent = false) {
      const e = this.enemy;
      if (!alive(e.sprite)) return;
      if (this.hot) {
        e.variantTint = this.baseTint ?? null;
        if (this.baseTint != null) e.sprite.setTint(this.baseTint);
        else e.sprite.clearTint();
      } else {
        if (this.baseTint === undefined) this.baseTint = e.variantTint ?? null;
        e.variantTint = 0x7f8c9c;
        e.sprite.setTint(0x7f8c9c);
      }
      if (!silent) this.anims.shake(e, 260, 3);
    },
    setHot(hot, text = null) {
      const e = this.enemy;
      if (this.baseTint === undefined) this.baseTint = e.variantTint ?? null;
      if (hot === this.hot) return;
      this.hot = hot;
      this.look();
      sfx(hot ? 'w10_lava_hot' : 'w10_lava_cool', { minGap: 0.15 });
      if (hot) this.api.burst('fire', e.x, e.y, 8);
      else this.api.burst('dust', e.x, e.y - e.radius * 0.5, 10, 0xeceff1);
      if (text) this.api.floatText(e.x, e.y - e.radius - 48, text, { color: hot ? '#FF8A65' : '#B3E5FC', size: 26 });
    },
    onAimStart(bird, turn) {
      const e = this.enemy;
      if (e.dead || turn === this.turn) return;
      this.turn = turn;
      if (turn <= this.coolUntil) return this.setHot(false);
      if (this.reheated === turn - 1) return; // recién recalentado: sigue caliente este turno
      this.setHot(!this.hot, this.hot ? '¡Se enfría: ahora es roca!' : '¡Vuelve a ser lava!');
    },
    update(t) {
      const e = this.enemy;
      if (alive(this.glow)) {
        const target = this.hot && e.visualAlpha !== 0 ? 0.42 + 0.16 * Math.sin(t * 0.006 + e.breathPhase) : 0;
        this.glow.setAlpha(this.glow.alpha + (target - this.glow.alpha) * 0.12);
      }
      if (e.body.speed < 0.4) {
        // lava: burbujea; roca: quieto, suelta vapor
        if (this.hot) {
          e.scaleMul.x = 1 + Math.sin(t * 0.005 + e.breathPhase) * 0.035;
          e.scaleMul.y = 1 - Math.sin(t * 0.005 + e.breathPhase) * 0.035;
        } else e.scaleMul.x = e.scaleMul.y = 1;
      }
      if (t > (this.nextFx || 0) && e.visualAlpha !== 0) {
        this.nextFx = t + (this.hot ? 420 : 900);
        if (this.hot) this.api.burst('fire', e.x + Phaser.Math.Between(-e.radius, e.radius) * 0.6, e.y - e.radius * 0.6, 1);
        else this.api.burst('dust', e.x + Phaser.Math.Between(-e.radius, e.radius) * 0.5, e.y - e.radius, 1, 0xeceff1);
      }
    },
    onDamage(amount, source) {
      const e = this.enemy;
      if (!source || amount < 2 || source.type === 'math' || source.type === 'reflect') return amount;
      // el pájaro de hielo lo enfría dos turnos
      if (source.type === 'bird' && source.birdId === 'ice' && this.hot) {
        this.coolUntil = this.turn + 2;
        this.setHot(false, '¡El hielo lo convierte en roca!');
        return amount * (this.cfg.cold ?? 1.3);
      }
      if (this.hot) {
        say(this, 'saidHot', '¡Lava blanda!', '#FF8A65', 1500);
        this.api.burst('fire', e.x, e.y, 4);
        sfx('w10_lava_plop', { minGap: 0.2 });
        return amount * (source.type === 'explosion' ? 0.6 : this.cfg.hot ?? 0.3);
      }
      say(this, 'saidCold', '¡Se agrieta!', '#B3E5FC', 1500);
      sfx('w10_rock_crack', { minGap: 0.2 });
      this.api.burst('shard_stone', e.x, e.y, 5);
      return amount * (this.cfg.cold ?? 1.3);
    },
    onDeath() {
      const e = this.enemy;
      const { api, scene } = this;
      const x = e.x;
      const y = e.y;
      api.burst('shard_stone', x, y, 14);
      api.burst('fire', x, y, 10);
      sfx('w10_lava_down');
      // revienta en lava: calienta lo de alrededor y agrieta los bloques cercanos
      api.after(60, () => {
        if (!scene.sys.isActive()) return;
        heatAt(scene, x, y, 110, 1, e);
        api.defer(() => {
          for (const b of api.blocksInRadius(x, y, 115)) if (!b.invulnerable && !b.body.isStatic) api.damage(b, 28, { type: 'mechanic', id: 'w10LavaGuard' });
        });
      });
    },
    qa() {
      return { hot: this.hot, turn: this.turn, coolUntil: this.coolUntil };
    },
    destroy() {
      if (this.offHeat) this.offHeat();
      kill(this.glow);
      this.glow = null;
    },
  },
};
