// ANIMACIONES DE VICTORIA ESPECIALES (3.0, agente scenery). Las usa scenes/VictoryScene.js.
//
//   const v = VictoryFx.describe(data);          → { level, scenario, bg, secret, secretType, boss, perfect, noErrors, title, ribbon }
//   VictoryFx.backdrop(scene, v);                → fondo del ESCENARIO del nivel (no el genérico del mundo) + su ambiente
//   VictoryFx.play(scene, v, { x, y, panel });   → celebración según el caso:
//        secreto  → un portal morado se abre en la esquina del panel y de él sale la insignia del tipo de
//                   secreto; motas mágicas (la franja de tipo/regla/premios es de SecretLevels.decorateVictory)
//        jefe     → el jefe vencido cae dando vueltas, trofeo que golpea el panel, fuegos artificiales
//        3 estrellas → sello «¡Perfecto!», arcoíris, lluvia de destellos dorados y fuegos artificiales
//        siempre  → confeti del tema del mundo (hojas, arena, nieve, pétalos, ascuas, estrellas…)
// Todo son tweens y emisores de la propia escena: se limpian al cerrarla.

import { GAME_W, GAME_H, FONTS } from '../../config/constants.js';
import AudioManager from '../../core/AudioManager.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import { getWorld } from '../../data/worlds.js';
import { getLevelById } from '../../data/levels/index.js';
import { SECRET_TYPES } from '../../data/levels/secret/index.js';
import { resolveScenery } from '../../data/scenery.js';
import { bossInfo } from '../../entities/bosses/index.js';
import AMBIENTS from '../../systems/scenery/ambient.js';
import Portal from './Portal.js';
import Discovery from './Discovery.js';

/** ambientes que funcionan solos (un emisor, sin update) y sirven de «confeti temático» */
const SELF_RUNNING = ['snow', 'embers', 'leaves', 'petals', 'dust', 'spores', 'motes', 'glints', 'bubbles'];
/** confeti temático por mundo cuando el escenario no aporta ninguno */
const WORLD_CONFETTI = {
  1: { type: 'leaves', density: 1.6 },
  2: { type: 'dust', density: 1.6 },
  3: { type: 'snow', density: 1.4 },
  4: { type: 'petals', density: 1.6 },
  5: { type: 'embers', density: 1.5 },
  6: { type: 'petals', density: 1.4, tints: [0xffe08a, 0xff9a6a, 0x7dfff0, 0xffffff] },
  7: { type: 'motes', density: 1.6 },
  8: { type: 'motes', density: 1.6, tints: [0x7dd8ff, 0xff9ae0, 0xffe08a] },
};

const VictoryFx = {
  /** Qué clase de victoria es y con qué escenario se jugó */
  describe(d) {
    const world = getWorld(d.worldId);
    let level = null;
    try {
      level = d.levelId ? getLevelById(d.levelId) : null;
    } catch (e) {
      level = null;
    }
    const scenario = level ? resolveScenery(level, world && world.bg) : null;
    const bg = (level && level.bg) || (scenario && scenario.bg) || (world && world.bg);
    const ex = d.extra || {};
    const secret = d.mode === 'secret' || !!d.secretId;
    const secretType = secret ? (ex.secret && ex.secret.secretType) || (level && level.secretType) || 'hidden' : null;
    const boss = !secret && d.mode !== 'challenge' && !!(d.bossType || (level && level.boss));
    const perfect = d.mode !== 'challenge' && d.stars >= 3;
    const v = { world, level, scenario, bg, secret, secretType, boss, perfect, noErrors: !!ex.noErrors, firstPerfect: perfect && (d.prevStars || 0) < 3 };
    v.kind = secret ? 'secret' : boss ? 'boss' : perfect ? 'perfect' : 'normal';
    v.title = secret ? '¡Secreto superado!' : boss ? '¡Jefe derrotado!' : '¡Nivel superado!';
    v.ribbon = secret ? 0x7e57c2 : boss ? 0xd84a3a : null;
    v.rays = secret ? 0xc79cff : boss ? 0xffb070 : 0xfff3b0;
    v.veil = secret ? 0x1c0f3a : boss ? 0x2a0f14 : 0x0b1630;
    return v;
  },

  /** Fondo del escenario jugado, oscurecido, con su ambiente como confeti temático. Devuelve la imagen. */
  backdrop(scene, v) {
    let key = v.bg;
    if (key) PlaceholderFactory.ensure(scene, key);
    if (!key || !scene.textures.exists(key)) key = scene.textures.exists(v.world && v.world.bg) ? v.world.bg : 'title_art';
    const bg = scene.add.image(GAME_W / 2, GAME_H / 2, key);
    bg.setScale(Math.max(GAME_W / bg.width, GAME_H / bg.height) * 1.06);
    // respiración lenta del fondo: da vida sin distraer
    scene.tweens.add({ targets: bg, scale: bg.scale * 1.04, x: GAME_W / 2 + 14, duration: 9000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    scene.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, v.veil, v.secret ? 0.56 : 0.5);
    // confeti temático: el ambiente del escenario (nieve, ascuas, pétalos…) o el del mundo
    const list = (v.scenario && v.scenario.ambient) || [];
    let spec = list.map((a) => (typeof a === 'string' ? { type: a } : a)).find((a) => SELF_RUNNING.includes(a.type));
    if (!spec) spec = WORLD_CONFETTI[v.world ? v.world.id : 1] || WORLD_CONFETTI[1];
    try {
      const inst = AMBIENTS[spec.type].create(scene, { ...spec, density: Math.max(1.3, spec.density || 1), depth: 1, bottom: GAME_H, top: 40 });
      scene.events.once('shutdown', () => inst.destroy && inst.destroy());
      v.confetti = spec.type;
    } catch (e) {
      console.warn('[VictoryFx] confeti temático', e);
    }
    return bg;
  },

  /**
   * Celebración especial. ctx: { x, y (centro del panel principal), panel (Panel, para añadirle insignias) }
   */
  play(scene, v, ctx) {
    const { x, y, panel } = ctx;
    const top = y - 360;
    if (v.secret) this.secret(scene, v, x, y, top, panel);
    else if (v.boss) this.boss(scene, v, x, y, top, panel, ctx.bossType);
    if (v.perfect) this.perfect(scene, v, x, y, top, panel, ctx.starsDoneAt ?? 2250);
    return v.kind;
  },

  // ---- secreto: la insignia del tipo de secreto sale de un portal en la esquina del panel
  // (el título de tipo, la regla y los premios los pinta progression/SecretLevels.decorateVictory en su franja)
  secret(scene, v, x, y, top, panel) {
    const cx = x - 392;
    const cy = y - 318;
    scene.time.delayedCall(350, () => AudioManager.play('sc_secret_win'));
    const portal = new Portal(scene, cx, cy, { size: 250, color: 'purple', frame: false, depth: 6, open: false });
    scene.time.delayedCall(450, () => portal.open(480));
    const info = SECRET_TYPES[v.secretType] || SECRET_TYPES.hidden;
    PlaceholderFactory.ensure(scene, info.icon);
    const ic = scene.add.image(cx, cy, info.icon).setDepth(7).setAngle(-10);
    const s0 = 150 / Math.max(ic.width, ic.height);
    ic.setScale(0);
    scene.tweens.add({
      targets: ic,
      scale: s0,
      delay: 1050,
      duration: 460,
      ease: 'Back.easeOut',
      onStart: () => {
        portal.pulse();
        Discovery.burst(scene, cx, cy, { color: 0xc79cff, size: 130, depth: 6.5, sound: false });
      },
      onComplete: () => portal.close({ ms: 420, destroy: true }),
    });
    scene.tweens.add({ targets: ic, angle: { from: -14, to: -6 }, delay: 1600, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // motas mágicas que suben por los lados del panel
    PlaceholderFactory.ensure(scene, 'sc_star4');
    const em = scene.add.particles(x, y, 'sc_star4', {
      x: { min: -470, max: 470 },
      y: { min: 200, max: 380 },
      speedY: { min: -150, max: -60 },
      lifespan: 2600,
      scale: { start: 0.6, end: 0 },
      rotate: { min: 0, max: 360 },
      tint: [0xc79cff, 0xffe08a, 0xffffff],
      blendMode: 'ADD',
      frequency: 120,
      maxAliveParticles: 22,
    });
    em.setDepth(3);
  },

  // ---- jefe: el jefe vencido, trofeo y fuegos artificiales
  boss(scene, v, x, y, top, panel, bossType) {
    scene.time.delayedCall(300, () => AudioManager.play('sc_boss_win'));
    Discovery.fireworks(scene, { count: 8, delay: 900, gap: 420, depth: 3, colors: [0xffd54f, 0xff7a5a, 0xffffff, 0xffb070, 0x7dd8ff] });
    // retrato del jefe derrotado (textura «hurt») cayendo en la esquina
    let key = null;
    try {
      const bi = bossInfo(bossType);
      key = [bi.hurtTexture, `${bi.texture}_hurt`, bi.texture].find((k) => k && scene.textures.exists(k));
    } catch (e) {
      key = null;
    }
    if (key) {
      const b = scene.add.image(-395, -620, key);
      const s = 190 / Math.max(b.width, b.height);
      b.setScale(s).setAngle(-140);
      panel.add(b);
      scene.tweens.add({ targets: b, y: -318, angle: -16, delay: 500, duration: 620, ease: 'Bounce.easeOut', onComplete: () => scene.cameras.main.shake(140, 0.005) });
      scene.tweens.add({ targets: b, angle: { from: -20, to: -11 }, delay: 1300, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    // trofeo que golpea la otra esquina
    const tk = ['icon_trophy_boss', 'icon_trophy'].find((k) => scene.textures.exists(k));
    if (tk) {
      const t = scene.add.image(396, -326, tk);
      const s = 150 / Math.max(t.width, t.height);
      t.setScale(s * 4).setAlpha(0).setAngle(30);
      panel.add(t);
      scene.tweens.add({
        targets: t,
        scale: s,
        alpha: 1,
        angle: 10,
        delay: 1150,
        duration: 320,
        ease: 'Cubic.easeIn',
        onComplete: () => {
          scene.cameras.main.shake(160, 0.007);
          Discovery.burst(scene, x + 396, y - 326, { color: 0xffd54f, size: 150, depth: 4 });
        },
      });
    }
  },

  // ---- 3 estrellas: «¡Perfecto!»
  perfect(scene, v, x, y, top, panel, at) {
    // arcoíris que sale por detrás del panel
    if (scene.textures.exists('fx_rainbow')) {
      const rb = scene.add.image(x, top + 150, 'fx_rainbow').setDepth(3).setAlpha(0);
      rb.setScale(960 / rb.width);
      scene.tweens.add({ targets: rb, alpha: 0.8, y: top + 40, delay: at, duration: 700, ease: 'Cubic.easeOut' });
    }
    scene.time.delayedCall(at, () => {
      AudioManager.play('sc_perfect');
      AudioManager.play('sc_sparkle');
      Discovery.fireworks(scene, { count: v.boss || v.secret ? 3 : 5, depth: 3, gap: 380 });
      // lluvia de destellos dorados sobre el panel
      PlaceholderFactory.ensure(scene, 'sc_star4');
      const em = scene.add.particles(x, top - 20, 'sc_star4', {
        x: { min: -420, max: 420 },
        speedY: { min: 160, max: 340 },
        speedX: { min: -30, max: 30 },
        lifespan: 2400,
        scale: { start: 0.75, end: 0.1 },
        rotate: { min: 0, max: 360 },
        tint: [0xffd54f, 0xfff3b0, 0xffffff],
        blendMode: 'ADD',
        frequency: 45,
        maxAliveParticles: 40,
      });
      em.setDepth(11);
      scene.time.delayedCall(2600, () => em.stop());
      scene.time.delayedCall(5200, () => em.destroy());
    });
    // sello
    const st = scene.add
      .text(-318, -52, v.noErrors ? '¡Perfecto!\n¡Sin fallos!' : '¡Perfecto!', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: v.noErrors ? '30px' : '36px', color: '#FFFFFF', stroke: '#D99A10', strokeThickness: 9, align: 'center' })
      .setOrigin(0.5)
      .setAngle(-12)
      .setAlpha(0);
    panel.add(st);
    scene.tweens.add({ targets: st, alpha: 1, scale: { from: 2.6, to: 1 }, delay: at + 120, duration: 300, ease: 'Back.easeOut' });
    scene.tweens.add({ targets: st, scale: 1.08, delay: at + 600, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  },
};

export default VictoryFx;
export { VictoryFx };
