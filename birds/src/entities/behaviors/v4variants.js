// Comportamientos de las VARIANTES de enemigo 4.0 (fundación + agente `elites`).
// Los añade entities/variants.js a cualquier enemigo con `variant` (data/variants.js). Formato de
// entities/behaviors/index.js: `this` = instancia con enemy, scene, api, cfg.
//   variantElite      «Coraza de élite»: el primer golpe de cada turno le hace (1 − reduce) del daño. Un golpe = todos
//                     los contactos del mismo choque (ventana de `window` ms, 300 por defecto).
//   variantLegendary  «Escudo legendario»: recibe (1 − reduce) del daño hasta que el jugador encadena
//                     `streak` aciertos seguidos; entonces cae el escudo (para siempre). Un fallo NO castiga:
//                     solo hay que volver a encadenar.
//   variantAscended   «Segunda vida»: la primera vez que su vida llegaría a 0 revive con `reviveRatio`. Un puntito
//                     turquesa enseña que le queda una vida; al gastarla se apagan el puntito, el aura y la insignia.
//   variantHud        Barra de vida de toda variante (aparece con el primer golpe). La añade entities/variants.js.
// Señales: placa dorada (coraza puesta) · cúpula (escudo legendario) · puntito turquesa (vida extra).
import { DEPTHS } from '../../config/constants.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';

function floatText(b, text, color) {
  const d = b.scene.destruction;
  // por encima de la insignia: así no se pisa con los textos del propio enemigo («¡Lo resiste!», «¡Choque!»…)
  if (d) d.floatText(b.enemy.x, b.enemy.y + (b.enemy.variantBadgeDy ?? -b.enemy.radius * 1.45) - 44, text, { color, size: 28 });
}

export default {
  variantElite: {
    spawn() {
      const e = this.enemy;
      this.armored = true;
      this.blocked = 0;
      // placa dorada junto a la insignia: se ve mientras la coraza del turno sigue puesta
      PlaceholderFactory.ensure(this.scene, 'fx_variant_plate');
      this.plate = this.scene.add.image(e.x, e.y, 'fx_variant_plate').setDepth(DEPTHS.enemies + 3);
      this.plateScale = Math.max(20, e.radius * 0.62) / 64;
      this.plate.setScale(this.plateScale);
      e.attach(this.plate, { dx: -e.radius * 0.95, dy: e.radius * 0.35, follow: 'body', inheritAlpha: true });
    },
    qa() {
      return { armored: this.armored, blocked: this.blocked, reduce: this.cfg.reduce ?? 0.5 };
    },
    setArmored(on) {
      this.armored = on;
      const p = this.plate;
      if (!p || !p.scene) return;
      const a = this.enemy.attachments.find((x) => x.obj === p);
      if (a) a.baseAlpha = on ? 1 : 0.22;
      if (on) this.scene.tweens.add({ targets: p, scale: { from: this.plateScale * 1.5, to: this.plateScale }, duration: 220, ease: 'Back.easeOut' });
    },
    onAimStart() {
      if (!this.armored) this.setArmored(true); // se recoloca la coraza en cada turno
      if (this.api && this.api.hint && !this.hinted) {
        this.hinted = true;
        const sys = this.scene.systems;
        if (sys && !sys.__variantEliteHint) {
          sys.__variantEliteHint = true;
          this.api.hint('Los enemigos de élite llevan coraza: el primer golpe de cada turno les hace la mitad.', { color: 0xb8860b, key: 'variant-elite' });
        }
      }
    },
    onDamage(amount, source) {
      if (amount < 2 || (source && (source.type === 'math' || source.type === 'reflect'))) return amount;
      const reduce = 1 - (this.cfg.reduce ?? 0.5);
      const now = this.api ? this.api.time : 0;
      // un «golpe» son todos los contactos del mismo choque (el pájaro rebota varias veces en un instante):
      // la coraza cubre los `window` ms siguientes al primero
      if (!this.armored) return now - (this.usedAt ?? -9999) <= (this.cfg.window ?? 300) ? amount * reduce : amount;
      this.usedAt = now;
      this.setArmored(false);
      this.blocked++;
      floatText(this, '¡Coraza de élite!', '#FFC93C');
      try {
        this.api.sfx('var_armor', { minGap: 0.15 });
      } catch (err) {
        /* sin audio */
      }
      return amount * reduce;
    },
    destroy() {
      this.plate = null; // el adorno lo limpia el enemigo
    },
  },

  variantLegendary: {
    spawn() {
      const e = this.enemy;
      const s = this.scene;
      this.up = true;
      this.blocked = 0;
      this.need = Math.max(1, Number(this.cfg.streak) || 2);
      PlaceholderFactory.ensure(s, 'fx_variant_shield');
      const img = s.add.image(e.x, e.y, 'fx_variant_shield').setDepth(DEPTHS.enemies + 2).setAlpha(0.85);
      img.setScale((e.radius * 2.9) / 128);
      this.dome = e.attach(img, { follow: 'body' });
      this.baseScale = img.scale;
      if (this.api && this.api.hint) this.api.hint(`Escudo legendario: acierta ${this.need} seguidas para romperlo`, { key: 'variant-legendary' });
    },
    qa() {
      return { up: this.up, need: this.need, blocked: this.blocked, reduce: this.cfg.reduce ?? 0.85 };
    },
    update(time) {
      if (this.up && this.dome && this.dome.scene) this.dome.setScale(this.baseScale * (1 + Math.sin(time * 0.005) * 0.05));
    },
    onAnswer(ev) {
      if (!this.up || !ev || !ev.correct) return;
      if ((ev.streak || 0) >= this.need) this.drop();
      else {
        floatText(this, `${ev.streak}/${this.need}`, '#D1B3FF');
        try {
          this.api.sfx('var_shield_tick', { minGap: 0.1 });
        } catch (err) {
          /* sin audio */
        }
      }
    },
    drop() {
      if (!this.up) return;
      this.up = false;
      const s = this.scene;
      const e = this.enemy;
      floatText(this, '¡Escudo roto!', '#D1B3FF');
      if (s.destruction) s.destruction.burst('spark', e.x, e.y, 14, 0xb388ff);
      try {
        this.api.sfx('enemy_shield_pop');
      } catch (err) {
        /* sin audio */
      }
      const img = this.dome;
      this.dome = null;
      if (img && img.scene) {
        e.attachments = e.attachments.filter((a) => a.obj !== img);
        s.tweens.add({ targets: img, scale: img.scale * 1.4, alpha: 0, duration: 260, onComplete: () => img.destroy() });
      }
    },
    onDamage(amount, source) {
      if (!this.up) return amount;
      if (amount >= 3) {
        this.blocked++;
        this.enemy.bark('¡Escudo!', '#D1B3FF', 900);
      }
      // auditoría 4.0: un golpe de verdad (≥ 3) siempre hace algo: sin esto, el 15 % de un golpe pequeño quedaba por debajo
      // del mínimo de Enemy.takeDamage (0,8) y el escudo lo dejaba en 0 en vez del 15 % documentado
      const out = amount * (1 - (this.cfg.reduce ?? 0.85));
      return amount >= 3 ? Math.max(out, 0.8) : out;
    },
    destroy() {
      if (this.dome && this.dome.scene) this.dome.destroy();
      this.dome = null;
    },
  },

  variantAscended: {
    spawn() {
      const e = this.enemy;
      this.lives = Math.max(0, Number(this.cfg.lives ?? 1));
      this.revived = 0;
      // puntito turquesa bajo la insignia = le queda una vida extra
      PlaceholderFactory.ensure(this.scene, 'fx_elite_pip');
      this.pip = this.scene.add.image(e.x, e.y, 'fx_elite_pip').setDepth(DEPTHS.enemies + 3).setTint(0x64ffda).setScale(0.8);
      e.attach(this.pip, { dx: e.radius * 0.95, dy: e.radius * 0.35, follow: 'body', inheritAlpha: true });
    },
    qa() {
      return { lives: this.lives, revived: this.revived, reviveRatio: this.cfg.reviveRatio ?? 0.5 };
    },
    update(time) {
      if (this.pip && this.pip.scene && this.lives > 0) this.pip.setScale(0.8 * (1 + Math.sin(time * 0.006) * 0.12));
    },
    onAimStart() {
      const sys = this.scene.systems;
      if (this.lives > 0 && sys && !sys.__variantAscHint && this.api && this.api.hint) {
        sys.__variantAscHint = true;
        this.api.hint('Los enemigos ascendidos tienen una segunda vida: ¡hay que vencerlos dos veces!', { color: 0x00897b, key: 'variant-ascended' });
      }
    },
    onDamage(amount) {
      const e = this.enemy;
      if (this.lives <= 0 || amount < e.hp) return amount;
      // segunda vida: no muere; se queda con parte de la vida y un instante sin recibir daño
      this.lives -= 1;
      this.revived += 1;
      const s = this.scene;
      e.hp = Math.max(1, Math.round(e.maxHp * (this.cfg.reviveRatio ?? 0.5)));
      e.invulnerable = true;
      s.time.delayedCall(700, () => {
        if (!e.dead) e.invulnerable = false;
      });
      floatText(this, '¡Segunda vida!', '#64FFDA');
      if (s.destruction) s.destruction.burst('star', e.x, e.y, 10, 0x64ffda);
      try {
        this.api.sfx('v4_revive');
      } catch (err) {
        /* sin audio */
      }
      e.hitWobble = 1;
      if (this.lives <= 0) {
        // ya no le quedan vidas: se apaga el puntito, el aura y la insignia (se ve que ahora sí cae)
        const fade = (obj, alpha) => {
          const a = obj && e.attachments.find((x) => x.obj === obj);
          if (a) a.baseAlpha = alpha;
          else if (obj && obj.scene) obj.setAlpha(alpha);
        };
        fade(this.pip, 0.15);
        fade(e.variantAura, 0.2);
        fade(e.variantBadge, 0.45);
      }
      return 0;
    },
    destroy() {
      this.pip = null; // lo limpia el enemigo
    },
  },

  // Barra de vida de cualquier variante (la añade entities/variants.js; aparece con el primer golpe) y latido del aura.
  variantHud: {
    spawn() {
      const e = this.enemy;
      const s = this.scene;
      this.w = Math.max(44, e.radius * 1.7);
      this.bg = s.add.rectangle(e.x, e.y, this.w + 4, 9, 0x1c1d2b, 0.85).setDepth(DEPTHS.enemies + 4).setVisible(false);
      this.bar = s.add.rectangle(e.x, e.y, this.w, 5, 0x6fe36f, 1).setDepth(DEPTHS.enemies + 5).setOrigin(0, 0.5).setVisible(false);
      const dy = (e.variantBadgeDy ?? -e.radius * 1.45) - Math.max(26, e.radius * 0.8) * 0.5 - 8; // justo encima de la insignia
      e.attach(this.bg, { dx: 0, dy, follow: 'body' });
      e.attach(this.bar, { dx: -this.w / 2, dy, follow: 'body' });
      this.shown = false;
      this.last = -1;
    },
    update(time) {
      const e = this.enemy;
      // latido del aura
      const au = e.variantAura;
      if (au && au.scene && e.variantAuraBase) au.setScale(e.variantAuraBase * (1 + (0.5 + 0.5 * Math.sin(time * 0.0035 + e.breathPhase)) * e.variantAuraPulse));
      if (!this.bar || !this.bar.scene) return;
      if (!this.shown) {
        if (e.hp >= e.maxHp) return;
        this.shown = true;
        // la insignia se coloca después de crear los comportamientos: la barra se ajusta ahora, justo encima
        const dy = (e.variantBadgeDy ?? -e.radius * 1.45) - Math.max(26, e.radius * 0.8) * 0.5 - 8;
        for (const a of e.attachments) if (a.obj === this.bg || a.obj === this.bar) a.dy = dy;
        this.bg.setVisible(true);
        this.bar.setVisible(true);
      }
      const k = Math.max(0, Math.min(1, e.hp / e.maxHp));
      if (k === this.last) return;
      this.last = k;
      this.bar.setScale(Math.max(0.02, k), 1);
      this.bar.setFillStyle(k > 0.55 ? 0x6fe36f : k > 0.25 ? 0xffc93c : 0xff5a5f, 1);
    },
    destroy() {
      this.bg = null;
      this.bar = null;
    },
  },
};
