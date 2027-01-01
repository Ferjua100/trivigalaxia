// Comportamientos de los enemigos del MUNDO 9 «El Abismo de los Titanes» (4.0). Dueño: agente `world9`.
// Formato y ganchos: entities/behaviors/index.js (spawn, update, onDamage, onHit, onDeath, destroy + ganchos del bus).
// `this` = instancia: this.enemy, this.scene, this.api (scene.api), this.cfg (parámetros), this.anims.
//
// Ids (configurables con {id, ...cfg} en el tipo o en la entrada del nivel):
//   w9Miner   coraza frontal + repara bloques agrietados entre disparos        cfg {front=0.45, radius=190, maxRepairs=3}
//   w9Worm    se entierra tras cada disparo y sale por otro agujero            cfg {holes:[x…] (sobre el suelo), every=1}
//   w9Scorp   se escabulle de lado al lanzar (flecha de aviso en el suelo)     cfg {step=90, blockMult=0.4}
//   w9Golem   capas de cristal: un golpe = una capa; explosión = todas          cfg {layers=3, shardRadius=115, shardDamage=22}
//   w9Bat     vuela; su aletazo empuja al pájaro que entra al cono y lo deja cansado todo el turno siguiente  cfg {reach=215, lift=10, drop=46}
//   w9Guard   escudo de runas frontal; cada acierto apaga una runa              cfg {runes=3, front=0.12}
//
// Reglas (8-9 años): todo se avisa (flecha, cono, polvo, runas encendidas), los enemigos solo cambian de sitio entre
// disparos (salvo el escorpión, cuya flecha dice exactamente dónde acabará) y ninguno hace perder la partida.

import AudioManager from '../../core/AudioManager.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import { DEPTHS, GROUND_Y } from '../../config/constants.js';
import { helpers } from './general.js';
import { MechHud } from '../../systems/mechanics/v3util.js';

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
/** ¿El golpe llega de frente (por el lado del tirachinas) y no por arriba? */
const frontal = (e, point, source) => {
  const p = point || (source && source.entity) || null;
  if (!p) return true;
  return p.x < e.x + e.radius * 0.15 && p.y > e.y - e.radius * 0.78;
};
/** Pista de la primera vez (una por tipo y partida, aunque haya varios enemigos iguales) */
const hintOnce = (beh, key, text) => {
  const s = beh.scene;
  if (!s.__w9hints) s.__w9hints = {};
  if (s.__w9hints[key]) return;
  s.__w9hints[key] = true;
  beh.api.hint(beh.cfg.hint || text);
};
const say = (beh, key, text, color, gap = 1400) => {
  const t = beh.api.time;
  if (t < (beh[key] || 0)) return;
  beh[key] = t + gap;
  beh.enemy.bark(text, color, 0, 24);
};

export default {
  // ===================================================================== MINERO ACORAZADO
  w9Miner: {
    spawn() {
      const e = this.enemy;
      this.repairs = 0;
      // farol: una luz cálida que parpadea (reposo)
      this.lamp = img(this.scene, 'fx_flash', e.x, e.y, DEPTHS.enemies + 0.2).setBlendMode('ADD').setTint(0xffc46b).setScale(0.32).setAlpha(0.5);
      e.attach(this.lamp, { dx: -e.radius * 0.55, dy: -e.radius * 0.95, follow: 'sprite' });
    },
    update(t) {
      const e = this.enemy;
      if (alive(this.lamp)) this.lamp.setAlpha(0.38 + 0.16 * Math.sin(t * 0.011 + e.breathPhase) + (Math.random() < 0.03 ? 0.2 : 0));
      // balanceo del pico mientras espera
      if (!e.isMoving && e.body.speed < 0.4) e.sprite.rotation += Math.sin(t * 0.003 + e.breathPhase) * 0.035;
    },
    onDamage(amount, source, point) {
      const e = this.enemy;
      if (!source) return amount;
      if (source.type === 'explosion') return amount * 1.4;
      if (source.type === 'impact' && source.entity && source.entity.kind === 'block' && source.entity.y < e.y - e.radius * 0.4) return amount * 1.3;
      if (source.type === 'bird' && frontal(e, point, source) && amount > 2) {
        this.api.burst('spark', e.x - e.radius * 0.7, e.y - e.radius * 0.1, 6, 0xffe082);
        sfx('w9_clang', { minGap: 0.15 });
        say(this, 'saidArmor', '¡Clonc!', '#CFD8DC');
        return amount * (this.cfg.front ?? 0.45);
      }
      if (amount > 3) sfx('w9_miner_hit', { minGap: 0.2 });
      return amount;
    },
    /** Entre disparos: arregla los bloques agrietados que tenga cerca (máx. cfg.maxRepairs veces) */
    onTurnResolved() {
      const e = this.enemy;
      if (e.dead || e.frozen || e.stunned || this.repairs >= (this.cfg.maxRepairs ?? 3)) return null;
      const R = this.cfg.radius ?? 190;
      const list = this.api
        .blocksInRadius(e.x, e.y, R)
        .filter((b) => !b.invulnerable && !b.body.isStatic && b.hp < b.maxHp - 1 && b.material !== 'tnt' && !b.tag)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)
        .slice(0, 2);
      if (!list.length) return null;
      this.repairs++;
      return turnAction(
        this,
        () => {
          e.bark('¡Clinc, clinc!', '#FFE082', 0, 26);
          this.anims.lunge(e, list[0].x < e.x ? -1 : 1, 18, 140);
          list.forEach((b, i) =>
            this.api.after(i * 220, () => {
              if (b.dead) return;
              sfx('w9_pick', { minGap: 0.05 });
              b.repair(Infinity);
              this.api.burst('spark', b.x, b.y, 8, 0xffe082);
              this.api.floatText(b.x, b.y - 30, '¡Arreglado!', { color: '#FFE082', size: 26 });
            }),
          );
        },
        1300,
      );
    },
    onDeath() {
      const e = this.enemy;
      this.api.burst('spark', e.x, e.y, 12, 0xcfd8dc);
      sfx('w9_miner_down');
    },
    destroy() {
      kill(this.lamp);
      this.lamp = null;
    },
  },

  // ===================================================================== GUSANO GIGANTE
  w9Worm: {
    spawn() {
      const e = this.enemy;
      const s = this.scene;
      const list = Array.isArray(this.cfg.holes) && this.cfg.holes.length ? this.cfg.holes.slice() : [e.x];
      if (!list.some((x) => Math.abs(x - e.x) < 30)) list.unshift(e.x);
      this.holes = list.map((x) => ({ x, mark: img(s, 'fx_w9_hole', x, GROUND_Y - 4, DEPTHS.blocks - 0.6).setOrigin(0.5, 0.82).setScale(0.92) }));
      this.at = this.holes.findIndex((h) => Math.abs(h.x - e.x) < 30);
      this.turns = 0;
      this.hidden = false;
      this.nextPuff = 0;
      this.next = this.pickNext();
      if (this.holes.length > 1) hintOnce(this, 'worm', '¡Un gusano gigante! Después de cada disparo se esconde y sale por otro agujero: el polvo te dice por cuál');
    },
    /** Siguiente agujero libre (en orden), o -1 */
    pickNext() {
      const e = this.enemy;
      const n = this.holes.length;
      const terrain = this.scene.terrain;
      for (let k = 1; k < n; k++) {
        const i = (this.at + k) % n;
        const h = this.holes[i];
        if (terrain && terrain.holeAt(h.x)) continue;
        if (!e.isSpotFree(h.x, GROUND_Y - e.radius - 3, e.radius * 0.92)) continue;
        return i;
      }
      return -1;
    },
    update(t) {
      const e = this.enemy;
      // asoma y se mece (reposo)
      if (!this.hidden && !e.isMoving) {
        e.animOffsetX = Math.sin(t * 0.0023 + e.breathPhase) * 3;
        e.sprite.rotation += Math.sin(t * 0.0031 + e.breathPhase) * 0.05;
      }
      // el polvo marca el agujero por el que saldrá después
      if (this.next >= 0 && t > this.nextPuff && this.scene.state === 'AIM') {
        this.nextPuff = t + 850;
        const h = this.holes[this.next];
        this.api.burst('dust', h.x + Phaser.Math.Between(-16, 16), GROUND_Y - 8, 3, 0xb08d57);
      }
    },
    onDamage(amount) {
      if (this.hidden) return 0;
      if (amount > 3) sfx('w9_worm_hit', { minGap: 0.2 });
      return amount;
    },
    onTurnResolved() {
      const e = this.enemy;
      if (e.dead || e.frozen || e.stunned || this.holes.length < 2) return null;
      this.turns++;
      if (this.turns % (this.cfg.every ?? 1)) return null;
      const i = this.pickNext();
      this.next = i;
      if (i < 0) return null;
      const dest = this.holes[i];
      return turnAction(
        this,
        () => {
          const s = this.scene;
          this.hidden = true;
          e.invulnerable = true;
          sfx('w9_dig');
          this.api.burst('dust', e.x, GROUND_Y - 6, 12, 0xb08d57);
          s.tweens.add({ targets: e.scaleMul, y: 0.08, duration: 300, ease: 'Quad.easeIn' });
          this.api.after(330, () => {
            if (e.dead) return;
            const b = e.body;
            M().Sleeping.set(b, false);
            M().Body.setPosition(b, { x: dest.x, y: GROUND_Y - e.radius - 1 });
            M().Body.setVelocity(b, { x: 0, y: 0 });
            this.at = i;
            this.api.burst('dust', dest.x, GROUND_Y - 6, 14, 0xb08d57);
            sfx('w9_worm_out');
            s.tweens.add({
              targets: e.scaleMul,
              y: 1,
              duration: 340,
              ease: 'Back.easeOut',
              onComplete: () => {
                this.hidden = false;
                e.invulnerable = false;
                this.next = this.pickNext();
              },
            });
            e.bark('¡Glup!', '#C5E1A5', 0, 26);
          });
        },
        1350,
      );
    },
    onDeath() {
      const e = this.enemy;
      this.api.burst('dust', e.x, e.y, 14, 0x9ccc65);
      sfx('w9_worm_down');
    },
    destroy() {
      (this.holes || []).forEach((h) => kill(h.mark));
      this.holes = [];
      if (this.enemy && this.enemy.scaleMul) this.enemy.scaleMul.y = 1;
    },
  },

  // ===================================================================== ESCORPIÓN DE PIEDRA
  w9Scorp: {
    spawn() {
      this.g = this.scene.add.graphics().setDepth(DEPTHS.enemies - 0.4);
      this.plan = null;
      this.dir = this.cfg.dir ?? (Math.random() < 0.5 ? -1 : 1);
      this.moved = false;
      this.hinted = false;
    },
    /** Elige hacia dónde se escabullirá (dentro de su apoyo y con sitio libre) */
    choose() {
      const e = this.enemy;
      const r = e.radius;
      const step = this.cfg.step ?? 90;
      const sup = e.findSupport();
      if (!sup) return null;
      const lo = sup.ground ? e.x - 400 : sup.minX + r * 0.8;
      const hi = sup.ground ? e.x + 400 : sup.maxX - r * 0.8;
      for (const d of [this.dir, -this.dir]) {
        for (const len of [step, step * 0.7]) {
          const x = Phaser.Math.Clamp(e.x + d * len, lo, hi);
          if (Math.abs(x - e.x) < 38) continue;
          let free = true;
          const n = Math.ceil(Math.abs(x - e.x) / (r * 0.5));
          for (let k = 1; k <= n && free; k++) free = e.isSpotFree(e.x + ((x - e.x) * k) / n, e.y - 4, r * 0.88);
          const terrain = this.scene.terrain;
          if (free && sup.ground && terrain && (terrain.holeAt(x - r) || terrain.holeAt(x + r))) free = false;
          if (free) return { x, dir: d };
        }
      }
      return null;
    },
    onAimStart() {
      const e = this.enemy;
      this.moved = false;
      this.plan = e.dead || e.frozen || !e.isGrounded() ? null : this.choose();
      if (this.plan && !this.hinted) {
        this.hinted = true;
        hintOnce(this, 'scorp', '¡El escorpión de piedra se escabulle cuando lanzas! Apunta a la punta de la flecha');
      }
    },
    onLaunch() {
      const e = this.enemy;
      if (this.moved || !this.plan || e.dead || e.frozen || e.stunned) return;
      this.moved = true;
      const p = this.plan;
      this.plan = null;
      this.dir = -p.dir; // el próximo turno, hacia el otro lado
      sfx('w9_scuttle');
      e.sprite.setFlipX(p.dir > 0);
      this.api.burst('dust', e.x, e.y + e.radius * 0.9, 5, 0xb0a090);
      e.slideTo(p.x, { ms: 520, onDone: () => alive(e.sprite) && e.sprite.setFlipX(false) });
    },
    update(t) {
      const e = this.enemy;
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      // pinzas que se abren y cierran (reposo)
      if (!e.isMoving && e.body.speed < 0.4) e.animOffsetX = Math.sin(t * 0.006 + e.breathPhase) * 1.6;
      const p = this.plan;
      if (!p || this.scene.state !== 'AIM') return;
      // flecha de aviso en el suelo: de sus patas al punto exacto donde acabará
      const y = e.y + e.radius - 5;
      const d = p.dir;
      const x0 = e.x + d * e.radius * 0.6;
      const x1 = p.x + d * e.radius * 0.3;
      const a = 0.65 + 0.3 * Math.sin(t * 0.009);
      g.lineStyle(9, 0x2b2d42, 0.55 * a).lineBetween(x0, y, x1, y);
      g.lineStyle(5, 0xffc93c, a).lineBetween(x0, y, x1, y);
      g.fillStyle(0x2b2d42, 0.55 * a).fillTriangle(x1 + d * 20, y, x1 - d * 4, y - 15, x1 - d * 4, y + 15);
      g.fillStyle(0xffc93c, a).fillTriangle(x1 + d * 15, y, x1 - d * 2, y - 10, x1 - d * 2, y + 10);
    },
    onDamage(amount, source) {
      if (source && source.type === 'impact' && source.entity && source.entity.kind === 'block') {
        if (amount > 4) say(this, 'saidShell', '¡Toc!', '#CFD8DC');
        return amount * (this.cfg.blockMult ?? 0.4);
      }
      if (amount > 3) sfx('w9_scorp_hit', { minGap: 0.2 });
      return amount;
    },
    onDeath() {
      const e = this.enemy;
      this.api.burst('shard_stone', e.x, e.y, 10);
      this.api.burst('spark', e.x, e.y - e.radius, 8, 0xce93d8);
      sfx('w9_scorp_down');
    },
    destroy() {
      kill(this.g);
      this.g = null;
    },
  },

  // ===================================================================== GÓLEM DE CRISTAL DEL ABISMO
  w9Golem: {
    spawn() {
      const e = this.enemy;
      this.total = Math.max(2, this.cfg.layers ?? 3);
      this.shown = this.total;
      this.lastHit = -1e9;
      this.pips = [];
      for (let i = 0; i < this.total; i++) {
        const p = img(this.scene, 'fx_w9_shard', e.x, e.y, DEPTHS.enemies + 0.3).setScale(0.5);
        e.attach(p, { dx: (i - (this.total - 1) / 2) * 20, dy: -e.radius * 1.5, follow: 'sprite' });
        this.pips.push(p);
      }
    },
    layersLeft() {
      const e = this.enemy;
      return Math.max(0, Math.ceil((e.hp / e.maxHp) * this.total - 1e-6));
    },
    update(t) {
      const e = this.enemy;
      const n = this.layersLeft();
      if (n !== this.shown) {
        this.shown = n;
        this.pips.forEach((p, i) => alive(p) && p.setAlpha(i < n ? 1 : 0.18).setTint(i < n ? 0xffffff : 0x555577));
        const k = 0.86 + 0.14 * (n / this.total);
        e.scaleMul.x = k;
        e.scaleMul.y = k;
      }
      // destellos del cristal (reposo)
      if (t > (this.nextGlint || 0)) {
        this.nextGlint = t + 1400 + Math.random() * 1600;
        if (this.scene.destruction && e.visualAlpha !== 0) this.api.burst('spark', e.x + Phaser.Math.Between(-20, 20), e.y - Phaser.Math.Between(0, e.radius), 1, 0xb39ddb);
      }
    },
    onDamage(amount, source) {
      const e = this.enemy;
      if (!source || amount < 4) return amount < 4 ? 0 : amount;
      // una explosión rompe todas las capas de golpe
      if (source.type === 'explosion' && amount >= 10) {
        this.api.floatText(e.x, e.y - e.radius - 46, '¡Todas las capas!', { color: '#FFB74D', size: 30 });
        this.shatter(3);
        return e.hp + 1;
      }
      // cualquier otro golpe: UNA capa (todos los contactos del mismo choque cuentan como uno)
      const now = this.api.time;
      if (now - this.lastHit < 350) return 0;
      this.lastHit = now;
      const layer = e.maxHp / this.total;
      const left = this.layersLeft();
      const target = (left - 1) * layer;
      this.shatter(1);
      if (left > 1) this.api.floatText(e.x, e.y - e.radius - 46, left - 1 === 1 ? '¡Queda 1 capa!' : `¡Quedan ${left - 1} capas!`, { color: '#D1C4E9', size: 28 });
      return Math.max(1, e.hp - target);
    },
    /** Esquirlas: efecto + daño pequeño a los BLOQUES de alrededor (ayudan a abrir su refugio) */
    shatter(k) {
      const e = this.enemy;
      const x = e.x;
      const y = e.y;
      sfx('w9_crystal', { minGap: 0.08 });
      this.api.burst('spark', x, y, 10 * k, 0xb39ddb);
      this.api.burst('shard_glass', x, y, 8 * k, 0xb39ddb);
      this.anims.shake(e, 320, 4);
      const R = this.cfg.shardRadius ?? 115;
      const dmg = (this.cfg.shardDamage ?? 22) * k;
      this.api.defer(() => {
        for (const b of this.api.blocksInRadius(x, y, R)) if (!b.invulnerable && !b.body.isStatic) this.api.damage(b, dmg, { type: 'mechanic', id: 'w9Golem' });
      });
    },
    onDeath() {
      sfx('w9_golem_down');
      this.api.burst('shard_glass', this.enemy.x, this.enemy.y, 16, 0x9575cd);
    },
    destroy() {
      (this.pips || []).forEach(kill);
      this.pips = [];
    },
  },

  // ===================================================================== MURCIÉLAGO TITÁNICO
  w9Bat: {
    spawn() {
      const e = this.enemy;
      e.body.ignoreGravity = true;
      this.home = { x: e.x, y: e.y };
      this.drop = 0; // cansado: baja
      this.ready = true;
      this.mode = 'fly';
      this.g = this.scene.add.graphics().setDepth(DEPTHS.enemies - 0.6);
      this.hinted = false;
    },
    reach() {
      return this.cfg.reach ?? 215;
    },
    onAimStart() {
      if (this.mode !== 'fly') return;
      if (this.tired) {
        // sopló en el turno anterior: este turno entero sigue cansado (más bajo y sin cono) → es el momento de darle
        this.tired = false;
        this.enemy.bark('¡Uf, uf…!', '#E1BEE7', 0, 24);
        return;
      }
      if (!this.ready) sfx('w9_flap', { intensity: 0.4 });
      this.ready = true;
      if (!this.hinted) {
        this.hinted = true;
        hintOnce(this, 'bat', '¡El murciélago titánico da un aletazo al pájaro que entra en su cono de viento! Después se cansa: al turno siguiente baja y no puede soplar');
      }
    },
    inCone(bx, by) {
      const e = this.enemy;
      const dx = bx - e.x;
      const dy = by - e.y;
      const d = Math.hypot(dx, dy);
      if (d > this.reach() || d < 4) return false;
      const a = Math.atan2(dy, dx); // el cono mira al tirachinas (izquierda) y un poco hacia abajo
      return Math.abs(Phaser.Math.Angle.Wrap(a - Phaser.Math.DegToRad(168))) < Phaser.Math.DegToRad(44);
    },
    onBirdUpdate(bird) {
      const e = this.enemy;
      if (!this.ready || this.mode !== 'fly' || e.dead || e.frozen || e.stunned || !bird || bird.state !== 'flying' || !bird.body) return;
      if (!this.inCone(bird.x, bird.y)) return;
      this.ready = false;
      this.tired = true;
      const v = bird.body.velocity;
      const Body = M().Body;
      Body.setVelocity(bird.body, { x: v.x * 0.45, y: Math.min(v.y, 0) * 0.3 - (this.cfg.lift ?? 10) });
      sfx('w9_flap');
      e.bark('¡Fuuush!', '#E1BEE7', 0, 28);
      this.api.floatText(bird.x, bird.y - 40, '¡Aletazo!', { color: '#E1BEE7', size: 30 });
      for (let i = 0; i < 4; i++) this.api.burst('dust', e.x - 40 - i * 36, e.y + 10 + i * 8, 3, 0xe1bee7);
      this.flapUntil = this.api.time + 520;
      // cansado: baja hasta el turno siguiente
      this.scene.tweens.add({ targets: this, drop: this.cfg.drop ?? 46, duration: 500, ease: 'Sine.easeOut' });
    },
    update(t, dt) {
      const e = this.enemy;
      const b = e.body;
      const g = this.g;
      if (alive(g)) g.clear();
      if (this.mode !== 'fly') {
        e.sprite.rotation += dt * 0.01;
        return;
      }
      if (this.ready && this.drop > 0.5) this.drop = Math.max(0, this.drop - dt * 0.09);
      // aleteo: se estira y encoge; más rápido durante el aletazo
      const fast = t < (this.flapUntil || 0);
      const w = Math.sin(t * (fast ? 0.045 : 0.012) + e.breathPhase);
      e.scaleMul.x = 1 + w * (fast ? 0.16 : 0.06);
      e.scaleMul.y = 1 - w * (fast ? 0.1 : 0.04);
      const y = this.home.y + this.drop + Math.sin(t * 0.0024 + e.breathPhase) * 7;
      const x = this.home.x + Math.sin(t * 0.0011 + e.breathPhase) * 10;
      if (b.isSleeping) M().Sleeping.set(b, false);
      M().Body.setPosition(b, { x, y });
      M().Body.setVelocity(b, { x: 0, y: 0 });
      M().Body.setAngle(b, 0);
      // cono de viento (solo si puede soplar)
      if (alive(g) && this.ready && !e.frozen && ['AIM', 'FLIGHT', 'QUESTION'].includes(this.scene.state)) {
        const R = this.reach();
        const a0 = Phaser.Math.DegToRad(168 - 44);
        const a1 = Phaser.Math.DegToRad(168 + 44);
        const p = 0.5 + 0.5 * Math.sin(t * 0.005);
        g.fillStyle(0xe1bee7, 0.1 + 0.05 * p);
        g.slice(e.x, y, R, a0, a1, false).fillPath();
        g.lineStyle(3, 0xffffff, 0.3 + 0.2 * p);
        for (let k = 1; k <= 3; k++) {
          const rr = (R * (k - 0.25 + ((t * 0.0006) % 1) * 0.6)) / 3.4;
          g.beginPath().arc(e.x, y, rr, a0 + 0.12, a1 - 0.12).strokePath();
        }
      }
    },
    onHit(other, vRel) {
      const e = this.enemy;
      if (e.dead) return;
      if (this.mode === 'fly' && other && other.kind === 'bird' && vRel > 1.2) sfx('w9_bat_hit', { minGap: 0.2 });
    },
    onDeath() {
      const e = this.enemy;
      this.api.burst('feather', e.x, e.y, 8, 0x7e57c2);
      sfx('w9_bat_down');
    },
    destroy() {
      kill(this.g);
      this.g = null;
      this.scene.tweens.killTweensOf(this);
    },
  },

  // ===================================================================== GUARDIÁN DE LAS PROFUNDIDADES
  w9Guard: {
    spawn() {
      const e = this.enemy;
      this.total = Math.max(1, this.cfg.runes ?? 3);
      this.runes = this.total;
      this.g = this.scene.add.graphics().setDepth(DEPTHS.enemies + 0.3);
      this.flash = 0;
      hintOnce(this, 'guard', '¡Un guardián con escudo de runas! Cada acierto apaga una runa: con tres, el escudo se rompe');
      this.chip();
    },
    up() {
      return this.runes > 0 && !this.enemy.dead;
    },
    /** Ficha del HUD: runas que le quedan al guardián que más tiene */
    chip() {
      const s = this.scene;
      const guards = (s.enemies || []).filter((x) => !x.dead && x.getBehavior && x.getBehavior('w9Guard'));
      const n = Math.max(0, ...guards.map((x) => x.getBehavior('w9Guard').runes), this.enemy.dead ? 0 : this.runes);
      const hud = MechHud.get(s);
      if (n > 0) hud.set('w9guard', { icon: 'fx_w9_rune', text: `Runas del escudo: ${n}`, color: '#00695C', pulse: true });
      else hud.remove('w9guard');
    },
    onAnswer({ correct }) {
      const e = this.enemy;
      if (!correct || !this.up()) return;
      this.runes--;
      this.flash = 1;
      sfx(this.runes ? 'w9_rune' : 'w9_shield_break', { minGap: 0.05 });
      if (this.runes) this.api.floatText(e.x, e.y - e.radius - 50, this.runes === 1 ? '¡Queda 1 runa!' : `¡Quedan ${this.runes} runas!`, { color: '#80FFEA', size: 28 });
      else {
        this.api.floatText(e.x, e.y - e.radius - 50, '¡Escudo roto!', { color: '#FFE082', size: 34 });
        this.api.burst('spark', e.x - e.radius, e.y, 18, 0x80ffea);
        this.api.burst('shard_stone', e.x - e.radius, e.y, 8);
        this.anims.shake(e, 500, 5);
      }
      this.chip();
    },
    onDamage(amount, source, point) {
      const e = this.enemy;
      if (!this.up() || !source || source.type !== 'bird' || amount < 2 || !frontal(e, point, source)) {
        if (amount > 3) sfx('w9_guard_hit', { minGap: 0.2 });
        return amount;
      }
      this.flash = 1;
      sfx('w9_shield', { minGap: 0.12 });
      this.api.burst('spark', e.x - e.radius * 0.9, e.y, 8, 0x80ffea);
      say(this, 'saidShield', '¡Escudo de runas!', '#80FFEA', 1800);
      return amount * (this.cfg.front ?? 0.12);
    },
    update(t, dt) {
      const e = this.enemy;
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      this.flash = Math.max(0, this.flash - dt / 350);
      // paso pesado de centinela (reposo)
      if (e.body.speed < 0.4) e.animOffsetX = -Math.max(0, Math.sin(t * 0.0018 + e.breathPhase)) * 3;
      if (!this.up() || e.visualAlpha === 0) return;
      // arco del escudo por delante, con una runa encendida por cada una que le queda
      const r = e.radius * 1.22;
      const p = 0.5 + 0.5 * Math.sin(t * 0.006);
      const a0 = Phaser.Math.DegToRad(125);
      const a1 = Phaser.Math.DegToRad(235);
      g.lineStyle(13, 0x0b3d38, 0.75).beginPath().arc(e.x, e.y, r, a0, a1).strokePath();
      g.lineStyle(8, this.flash > 0 ? 0xffffff : 0x1de9b6, 0.55 + 0.3 * p + 0.15 * this.flash).beginPath().arc(e.x, e.y, r, a0, a1).strokePath();
      for (let i = 0; i < this.total; i++) {
        const a = Phaser.Math.Linear(a0, a1, (i + 0.5) / this.total);
        const x = e.x + Math.cos(a) * r;
        const y = e.y + Math.sin(a) * r;
        g.fillStyle(0x0b3d38, 1).fillCircle(x, y, 9);
        g.fillStyle(i < this.runes ? 0x80ffea : 0x37474f, i < this.runes ? 0.8 + 0.2 * p : 1).fillCircle(x, y, 6);
      }
    },
    onDeath() {
      const e = this.enemy;
      this.api.burst('shard_stone', e.x, e.y, 14);
      this.api.burst('spark', e.x, e.y, 10, 0x80ffea);
      sfx('w9_guard_down');
      this.runes = 0;
      this.api.after(50, () => this.chip());
    },
    destroy() {
      kill(this.g);
      this.g = null;
    },
  },
};
