// EVENTOS de clima (dueño: agente "events"). Formato de una definición (igual que las mecánicas):
//   storm: {
//     label: 'Tormenta',                     // nombre para avisos / colección
//     minWorld: 2,                           // mundo mínimo para el sorteo aleatorio
//     turns: 2,                              // duración en turnos (opcional; cfg.turns la cambia)
//     telegraph: {text, ms, color?, stroke?} // AVISO PREVIO OBLIGATORIO (o función (cfg) → objeto).
//                                            // Puede incluir warn(inst) para anillos/flechas propios.
//     start(scene, cfg) {},                  // empieza (tras el aviso). `this` = instancia:
//                                            //   scene, api, cfg, level, rng (con semilla), eventType,
//                                            //   random (bool), finish() para terminar
//     update(time, dt) {}, end() {},         // end(): limpieza SIEMPRE (también al salir del nivel;
//                                            //   entonces this.closing === true: destruir sin tweens)
//     onLaunch(bird) {} …                    // + cualquier gancho del bus
//   }
//     canRun(cfg) → false + fallback: 'otroTipo'   // si aquí no puede ocurrir, se lanza el de reserva
//     focusX() → x de mundo                  // la cámara lo enseña durante el aviso (y lockMs después)
//     lockMs: 500                            // ms tras empezar en que el jugador mira y aún no apunta
//     icon: 'icon_event'                     // icono del cartel (por defecto icon_event)
// En este archivo: storm (tormenta), quake (temblor, mundo 5+), lowGravity (gravedad lunar, mundo 8).
// Reglas (8-9 años): se avisa siempre, dura poco, nunca provoca perder y, si molesta, también ayuda.

import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import AudioManager from '../../core/AudioManager.js';
import { DEPTHS, GAME_W, GAME_H, GROUND_Y, PHYS, SLING_X, FONTS } from '../../config/constants.js';

/** Suma un incremento a la gravedad actual (varios eventos/mecánicas pueden convivir) */
function addGravity(api, dx, dy) {
  const g = api.getGravity();
  api.setGravity({ x: (g.x || 0) + dx, y: (g.y ?? PHYS.gravityY) + dy });
}

/** Indicador de mundo sobre el tirachinas: flecha grande + texto (se ve mientras se apunta) */
function aimSign(scene, text, { dir = 0, color = 0x3a8ee6, y = 330 } = {}) {
  const c = scene.add.container(SLING_X + 40, y).setDepth(DEPTHS.fx + 3);
  const t = scene.add.text(0, 44, text, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '30px', color: '#FFFFFF', stroke: '#1A237E', strokeThickness: 6 }).setOrigin(0.5);
  const g = scene.add.graphics();
  if (dir) {
    // flecha horizontal
    const L = 70;
    const x0 = dir > 0 ? -L : -L + 40; // cuerpo de 100 px; la punta ocupa los 40 del lado de `dir`
    g.fillStyle(0x1a237e, 0.95);
    g.fillRoundedRect(x0 - 5, -16, 110, 32, 12);
    g.fillTriangle(dir * (L + 10), 0, dir * (L - 44), -36, dir * (L - 44), 36);
    g.fillStyle(color, 1);
    g.fillRoundedRect(x0, -11, 100, 22, 9);
    g.fillTriangle(dir * L, 0, dir * (L - 38), -26, dir * (L - 38), 26);
  }
  c.add([g, t]);
  c.setAlpha(0);
  scene.tweens.add({ targets: c, alpha: 1, duration: 350 });
  const bob = dir ? scene.tweens.add({ targets: g, x: dir * 16, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }) : null;
  return {
    container: c,
    destroy(fade = true) {
      if (bob) bob.stop();
      if (!c.scene) return;
      if (fade && scene.sys.isActive()) scene.tweens.add({ targets: c, alpha: 0, duration: 350, onComplete: () => c.destroy() });
      else c.destroy();
    },
  };
}

export default {
  /**
   * TORMENTA: viento lateral que desvía SOLO a los pájaros (la trayectoria prevista YA lo tiene en cuenta,
   * así que el niño ve hacia dónde irá el disparo). Nubarrones, lluvia inclinada, rachas y una flecha
   * de viento sobre el tirachinas. cfg: {wind: ±0.28, turns: 2}
   */
  storm: {
    label: 'Tormenta',
    minWorld: 2,
    turns: 2,
    lockMs: 700,
    telegraph: { text: '¡Tormenta!\nEl viento empuja a los pájaros', ms: 1900, color: '#E3F2FD', stroke: '#1A237E', accent: 0x64b5f6 },
    start(scene, cfg) {
      const dir = cfg.wind != null ? Math.sign(cfg.wind) || 1 : this.rng() < 0.5 ? -1 : 1;
      this.wind = cfg.wind != null ? Number(cfg.wind) : dir * 0.28;
      this.dir = dir;
      // el viento SOLO empuja a los pájaros en vuelo (api.addWind): bloques y enemigos no se mueven,
      // así que la tormenta nunca derriba el nivel ella sola
      this.unwind = this.api.addWind(this.wind);
      this.applied = true;
      AudioManager.play('v3_thunder');
      scene.cameras.main.flash(260, 235, 245, 255);
      // nubarrones pegados a la pantalla
      this.views = [];
      const cloudKey = PlaceholderFactory.ensure(scene, 'fx_stormcloud');
      for (let i = 0; i < 4; i++) {
        const c = scene.add.image(180 + i * 420, -160, cloudKey).setScrollFactor(0).setDepth(DEPTHS.fx + 2).setAlpha(0.94).setFlipX(i % 2 === 1);
        c.setScale((360 + (i % 2) * 70) / c.width);
        scene.tweens.add({ targets: c, y: 40 + (i % 2) * 22, duration: 700, delay: i * 110, ease: 'Sine.easeOut' });
        this.views.push(c);
      }
      // lluvia inclinada y rachas de viento (imágenes recicladas: sin crear objetos por frame)
      const dropKey = PlaceholderFactory.ensure(scene, 'fx_raindrop');
      const streakKey = PlaceholderFactory.ensure(scene, 'fx_windstreak');
      this.drops = [];
      const slant = dir * 0.42;
      for (let i = 0; i < 46; i++) {
        const d = scene.add.image(Math.random() * (GAME_W + 300) - 150, Math.random() * GAME_H, dropKey).setScrollFactor(0).setDepth(DEPTHS.fx + 1).setAlpha(0.5 + Math.random() * 0.3);
        d.setRotation(-Math.atan(slant));
        d.vy = 900 + Math.random() * 500;
        d.vx = d.vy * slant;
        this.drops.push(d);
        this.views.push(d);
      }
      this.gusts = [];
      for (let i = 0; i < 6; i++) {
        const g = scene.add.image(Math.random() * GAME_W, 190 + i * 95, streakKey).setScrollFactor(0).setDepth(DEPTHS.fx + 1).setAlpha(0.6).setFlipX(dir < 0);
        g.setScale((0.7 + Math.random() * 0.6) * (260 / g.width));
        g.speed = (520 + Math.random() * 320) * dir;
        this.gusts.push(g);
        this.views.push(g);
      }
      this.veil = scene.add.rectangle(0, 0, GAME_W, GAME_H, 0x1a237e, 0).setOrigin(0).setScrollFactor(0).setDepth(DEPTHS.fx);
      scene.tweens.add({ targets: this.veil, fillAlpha: 0.18, duration: 700 });
      this.views.push(this.veil);
      this.sign = aimSign(scene, 'VIENTO', { dir, color: 0x90caf9 });
      this.nextBolt = (this.api.time || 0) + 4200;
      this.api.hint(dir > 0 ? 'El viento sopla hacia la derecha: ¡mira la línea de puntos!' : 'El viento sopla hacia la izquierda: ¡mira la línea de puntos!', { color: 0x3a8ee6 });
    },
    update(time, dt) {
      const k = dt / 1000;
      for (const g of this.gusts || []) {
        g.x += g.speed * k;
        if (g.x > GAME_W + 200) g.x = -200;
        if (g.x < -200) g.x = GAME_W + 200;
      }
      for (const d of this.drops || []) {
        d.x += d.vx * k;
        d.y += d.vy * k;
        if (d.y > GAME_H + 20) {
          d.y = -20;
          d.x = Math.random() * (GAME_W + 300) - 150;
        }
      }
      // relámpago lejano de vez en cuando (solo luz y trueno suave)
      if (time > this.nextBolt) {
        this.nextBolt = time + 5200 + Math.random() * 2500;
        this.scene.cameras.main.flash(160, 225, 235, 255);
        AudioManager.play('v3_thunder', { intensity: 0.45, minGap: 1 });
      }
    },
    end() {
      const scene = this.scene;
      if (this.unwind) this.unwind();
      this.unwind = null;
      this.applied = false;
      if (this.sign) this.sign.destroy(!this.closing);
      this.sign = null;
      for (const v of this.views || []) {
        if (!v.scene) continue;
        if (!this.closing && scene.sys.isActive()) scene.tweens.add({ targets: v, alpha: 0, duration: 400, onComplete: () => v.destroy() });
        else v.destroy();
      }
      this.views = [];
      this.gusts = [];
      this.drops = [];
      if (!this.closing && scene.sys.isActive()) this.api.toast('La tormenta se aleja', { color: 0x3a8ee6, duration: 1200 });
    },
  },

  /**
   * TEMBLOR (mundo 5+): la tierra tiembla y TODOS los bloques se agrietan un poco (ayuda: las
   * estructuras quedan más frágiles). No hace daño a los pájaros ni cambia el disparo.
   * cfg: {power: 0.22 (fracción de la vida de cada bloque), enemyDamage: 8}
   */
  quake: {
    label: 'Temblor',
    minWorld: 5,
    lockMs: 1500,
    telegraph(cfg) {
      return {
        text: '¡Temblor!\nLas estructuras se agrietan',
        ms: 1700,
        color: '#FFE0B2',
        stroke: '#4E342E',
        accent: 0xff8a00,
        warn: (inst) => {
          inst.scene.cameras.main.shake(1700, 0.0025);
          AudioManager.play('v3_rumble', { intensity: 0.5 });
        },
      };
    },
    focusX() {
      const bl = this.api.blocks();
      if (!bl.length) return null;
      return bl.reduce((s, b) => s + b.x, 0) / bl.length;
    },
    start(scene, cfg) {
      const power = Math.max(0.05, Math.min(0.45, cfg.power ?? 0.22));
      scene.cameras.main.shake(900, 0.011);
      AudioManager.play('v3_rumble');
      if (scene.destruction) scene.destruction.wakeAll();
      const M = Phaser.Physics.Matter.Matter;
      const src = { type: 'event', id: 'quake' };
      let n = 0;
      for (const b of this.api.blocks()) {
        if (b.invulnerable) continue;
        // nunca rompe del todo: deja al menos un 12 % de vida (lo remata el jugador)
        const dmg = Math.min(b.maxHp * power, Math.max(0, b.hp - b.maxHp * 0.12)) / (b.damageMultiplier ? b.damageMultiplier() || 1 : 1);
        if (dmg > 0) this.api.damage(b, dmg, src);
        if (!b.dead && b.body && !b.body.isStatic) {
          M.Body.setVelocity(b.body, { x: b.body.velocity.x + (this.rng() - 0.5) * 1.6, y: b.body.velocity.y - this.rng() * 0.8 });
          M.Body.setAngularVelocity(b.body, b.body.angularVelocity + (this.rng() - 0.5) * 0.02);
        }
        if (n++ % 3 === 0) this.api.burst('dust', b.x, b.y + b.h / 2, 3);
      }
      const ed = cfg.enemyDamage ?? 8;
      if (ed > 0) for (const e of this.api.enemies()) if (e.kind !== 'boss' && e.hp > ed + 1) this.api.damage(e, ed, src);
      for (let x = 900; x < 2300; x += 140) this.api.burst('dust', x + this.rng() * 80, GROUND_Y - 6, 4);
      this.api.hint('¡El temblor ha agrietado los bloques! Ahora se rompen antes.', { color: 0xff8a00 });
      this.finish();
    },
  },

  /**
   * GRAVEDAD LUNAR (mundo 8): durante unos turnos todo pesa menos y los pájaros vuelan más lejos.
   * La línea de puntos lo enseña. cfg: {factor: 0.6, turns: 2}
   */
  lowGravity: {
    label: 'Gravedad lunar',
    minWorld: 8,
    turns: 2,
    lockMs: 600,
    telegraph: { text: '¡Gravedad lunar!\nLos pájaros vuelan más lejos', ms: 1800, color: '#E1F5FE', stroke: '#311B92', accent: 0xb388ff },
    start(scene, cfg) {
      const g = this.api.getGravity();
      const factor = Math.max(0.35, Math.min(0.9, cfg.factor ?? 0.6));
      this.delta = (g.y ?? PHYS.gravityY) * (factor - 1);
      addGravity(this.api, 0, this.delta);
      this.applied = true;
      AudioManager.play('v3_float');
      // motas que suben despacio (pegadas a la pantalla)
      const key = PlaceholderFactory.ensure(scene, 'fx_star2');
      this.motes = [];
      for (let i = 0; i < 16; i++) {
        const m = scene.add.image(Math.random() * GAME_W, Math.random() * GAME_H, key).setScrollFactor(0).setDepth(DEPTHS.fx + 1).setAlpha(0.35 + Math.random() * 0.3).setTint(0xb39ddb);
        m.setScale((14 + Math.random() * 16) / m.width);
        m.vy = -(18 + Math.random() * 30);
        this.motes.push(m);
      }
      this.veil = scene.add.rectangle(0, 0, GAME_W, GAME_H, 0x311b92, 0).setOrigin(0).setScrollFactor(0).setDepth(DEPTHS.fx);
      scene.tweens.add({ targets: this.veil, fillAlpha: 0.1, duration: 600 });
      this.sign = aimSign(scene, 'POCA GRAVEDAD', { dir: 0 });
      this.api.hint('Todo pesa menos: ¡mira la línea de puntos antes de lanzar!', { color: 0x7c4dff });
    },
    update(time, dt) {
      for (const m of this.motes || []) {
        m.y += (m.vy * dt) / 1000;
        m.rotation += dt / 1400;
        if (m.y < -20) {
          m.y = GAME_H + 20;
          m.x = Math.random() * GAME_W;
        }
      }
    },
    end() {
      const scene = this.scene;
      if (this.applied && !this.closing) addGravity(this.api, 0, -this.delta);
      this.applied = false;
      if (this.sign) this.sign.destroy(!this.closing);
      this.sign = null;
      for (const v of [...(this.motes || []), this.veil]) {
        if (!v || !v.scene) continue;
        if (!this.closing && scene.sys.isActive()) scene.tweens.add({ targets: v, alpha: 0, duration: 400, onComplete: () => v.destroy() });
        else v.destroy();
      }
      this.motes = [];
      if (!this.closing && scene.sys.isActive()) this.api.toast('La gravedad vuelve a ser normal', { color: 0x7c4dff, duration: 1200 });
    },
  },
};
