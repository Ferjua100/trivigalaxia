// Transiciones entre escenas.
// Uso (igual que siempre): Transitions.go(this, 'Game', {worldId:1, levelIndex:0}); y en create(): Transitions.enter(this);
//
// 3.0 (agente scenery): varios ESTILOS. `go` elige uno según el destino y `enter` (en la escena nueva) lo
// termina con el mismo estilo, así que ninguna escena tiene que cambiar su código:
//   'wipe'     barrido diagonal clásico (menús)
//   'iris'     círculo que se cierra/abre con el color del mundo (entrar a un nivel)
//   'curtain'  dos telones que se cierran/abren (volver al mapa o al selector)
//   'portal'   remolino morado que lo engulle todo (niveles secretos y pantalla de descubrimiento)
//   'stars'    destello dorado con rayos (victoria)
//   'fade'     fundido oscuro (derrota)
// Forzar uno: Transitions.go(scene, key, data, { style: 'portal', color: 0x7e57c2 }).
// Todos duran menos de medio segundo y solo usan un Graphics o dos imágenes.

import { GAME_W, GAME_H, DEPTHS } from '../config/constants.js';
import { WORLDS } from '../data/worlds.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import AudioManager from '../core/AudioManager.js';

const WIPE_COLOR = 0x1b2a49;
const STRIPE_COLOR = 0xff8a00;
const SLANT = 260;
const CX = GAME_W / 2;
const CY = GAME_H / 2;
const R_MAX = Math.hypot(CX, CY) + 40;
const PORTAL_COLOR = 0x2a1458;

function shade(c, k) {
  const r = Math.min(255, Math.round(((c >> 16) & 255) * k));
  const g = Math.min(255, Math.round(((c >> 8) & 255) * k));
  const b = Math.min(255, Math.round((c & 255) * k));
  return (r << 16) | (g << 8) | b;
}

function worldColor(worldId) {
  const w = WORLDS.find((x) => x.id === Number(worldId));
  return w ? shade(w.color, 0.55) : WIPE_COLOR;
}

/** Estilo por defecto según el destino */
function pick(scene, key, data) {
  const from = scene.scene.key;
  if (key === 'Game') return data && data.secretId ? { style: 'portal', color: PORTAL_COLOR } : { style: 'iris', color: worldColor(data && data.worldId) };
  if (key === 'Discovery') return { style: 'portal', color: PORTAL_COLOR };
  if (key === 'Victory') return { style: 'stars', color: 0xfff3b0 };
  if (key === 'Defeat') return { style: 'fade', color: 0x141a30 };
  if ((key === 'WorldMap' || key === 'LevelSelect') && (from === 'Game' || from === 'Victory' || from === 'Defeat' || from === 'Discovery')) return { style: 'curtain', color: worldColor(data && data.worldId) };
  return { style: 'wipe', color: WIPE_COLOR };
}

function makeWipe(scene, color) {
  const g = scene.add.graphics().setScrollFactor(0).setDepth(DEPTHS.transition);
  const W = GAME_W + SLANT * 2;
  g.fillStyle(STRIPE_COLOR, 1);
  g.fillPoints(
    [
      { x: -40, y: 0 },
      { x: W + 40, y: 0 },
      { x: W - SLANT + 40, y: GAME_H },
      { x: -SLANT - 40, y: GAME_H },
    ],
    true,
  );
  g.fillStyle(color ?? WIPE_COLOR, 1);
  g.fillPoints(
    [
      { x: 0, y: 0 },
      { x: W, y: 0 },
      { x: W - SLANT, y: GAME_H },
      { x: -SLANT, y: GAME_H },
    ],
    true,
  );
  return g;
}

/** Dibuja todo lo de FUERA de un círculo de radio r (4 cuñas por cuadrante: sin máscaras) */
function drawIris(g, r, color, trim) {
  g.clear();
  if (r <= 1) {
    g.fillStyle(color, 1).fillRect(-20, -20, GAME_W + 40, GAME_H + 40);
    return;
  }
  const N = 40;
  g.fillStyle(color, 1);
  // anillo exterior como polígono: borde del círculo + esquinas de la pantalla, por mitades
  for (const half of [0, 1]) {
    const a0 = half ? Math.PI : 0;
    g.beginPath();
    for (let i = 0; i <= N; i++) {
      const a = a0 + (i / N) * Math.PI;
      g.lineTo(CX + Math.cos(a) * r, CY + Math.sin(a) * r);
    }
    if (!half) {
      g.lineTo(-20, CY);
      g.lineTo(-20, GAME_H + 20);
      g.lineTo(GAME_W + 20, GAME_H + 20);
      g.lineTo(GAME_W + 20, CY);
    } else {
      g.lineTo(GAME_W + 20, CY);
      g.lineTo(GAME_W + 20, -20);
      g.lineTo(-20, -20);
      g.lineTo(-20, CY);
    }
    g.closePath();
    g.fillPath();
  }
  if (trim != null && r < R_MAX - 60) {
    g.lineStyle(10, trim, 1);
    g.strokeCircle(CX, CY, r + 4);
  }
}

function swirl(scene) {
  PlaceholderFactory.ensure(scene, 'sc_swirl');
  return scene.add
    .image(CX, CY, 'sc_swirl')
    .setScrollFactor(0)
    .setDepth(DEPTHS.transition + 1)
    .setBlendMode('ADD')
    .setTint(0xc79cff);
}

const OUT = {
  wipe(scene, o, done) {
    const g = makeWipe(scene, o.color);
    g.x = -GAME_W - SLANT * 2;
    scene.tweens.add({ targets: g, x: -SLANT / 2, duration: 380, ease: 'Cubic.easeIn', onComplete: done });
  },
  iris(scene, o, done) {
    const g = scene.add.graphics().setScrollFactor(0).setDepth(DEPTHS.transition);
    const st = { r: R_MAX };
    drawIris(g, st.r, o.color, STRIPE_COLOR);
    scene.tweens.add({ targets: st, r: 0, duration: 430, ease: 'Cubic.easeIn', onUpdate: () => drawIris(g, st.r, o.color, STRIPE_COLOR), onComplete: done });
  },
  curtain(scene, o, done) {
    const g = scene.add.graphics().setScrollFactor(0).setDepth(DEPTHS.transition);
    const st = { k: 0 };
    const draw = () => {
      const w = (GAME_W / 2 + 14) * st.k;
      g.clear();
      g.fillStyle(o.color, 1).fillRect(0, 0, w, GAME_H).fillRect(GAME_W - w, 0, w, GAME_H);
      g.fillStyle(STRIPE_COLOR, 1).fillRect(w - 14, 0, 14, GAME_H).fillRect(GAME_W - w, 0, 14, GAME_H);
    };
    draw();
    scene.tweens.add({ targets: st, k: 1, duration: 380, ease: 'Cubic.easeIn', onUpdate: draw, onComplete: done });
  },
  portal(scene, o, done) {
    const g = scene.add.graphics().setScrollFactor(0).setDepth(DEPTHS.transition);
    const sw = swirl(scene).setScale(0).setAlpha(0);
    const st = { r: R_MAX };
    AudioManager.play('sc_portal');
    scene.tweens.add({ targets: sw, scale: 3.4, alpha: 1, angle: 300, duration: 480, ease: 'Cubic.easeIn' });
    scene.tweens.add({ targets: st, r: 0, duration: 480, ease: 'Cubic.easeIn', onUpdate: () => drawIris(g, st.r, o.color, 0xc79cff), onComplete: done });
  },
  stars(scene, o, done) {
    PlaceholderFactory.ensure(scene, 'sc_burst');
    const r = scene.add.rectangle(0, 0, GAME_W, GAME_H, o.color, 1).setOrigin(0).setScrollFactor(0).setDepth(DEPTHS.transition).setAlpha(0);
    const b = scene.add.image(CX, CY, 'sc_burst').setScrollFactor(0).setDepth(DEPTHS.transition + 1).setBlendMode('ADD').setTint(0xffe08a).setScale(0.2).setAlpha(0);
    scene.tweens.add({ targets: b, scale: 5, alpha: 1, angle: 50, duration: 420, ease: 'Cubic.easeIn' });
    scene.tweens.add({ targets: r, alpha: 1, duration: 420, ease: 'Cubic.easeIn', onComplete: done });
  },
  fade(scene, o, done) {
    const r = scene.add.rectangle(0, 0, GAME_W, GAME_H, o.color, 1).setOrigin(0).setScrollFactor(0).setDepth(DEPTHS.transition).setAlpha(0);
    scene.tweens.add({ targets: r, alpha: 1, duration: 420, ease: 'Sine.easeIn', onComplete: done });
  },
};

const IN = {
  wipe(scene, o) {
    const g = makeWipe(scene, o.color);
    g.x = -SLANT / 2;
    scene.tweens.add({ targets: g, x: GAME_W + SLANT, duration: 420, delay: 60, ease: 'Cubic.easeOut', onComplete: () => g.destroy() });
    scene.cameras.main.fadeIn(250, 27, 42, 73);
  },
  iris(scene, o) {
    const g = scene.add.graphics().setScrollFactor(0).setDepth(DEPTHS.transition);
    const st = { r: 0 };
    drawIris(g, 0, o.color, STRIPE_COLOR);
    scene.tweens.add({ targets: st, r: R_MAX, duration: 480, delay: 80, ease: 'Cubic.easeOut', onUpdate: () => drawIris(g, st.r, o.color, STRIPE_COLOR), onComplete: () => g.destroy() });
  },
  curtain(scene, o) {
    const g = scene.add.graphics().setScrollFactor(0).setDepth(DEPTHS.transition);
    const st = { k: 1 };
    const draw = () => {
      const w = (GAME_W / 2 + 14) * st.k;
      g.clear();
      g.fillStyle(o.color, 1).fillRect(0, 0, w, GAME_H).fillRect(GAME_W - w, 0, w, GAME_H);
      g.fillStyle(STRIPE_COLOR, 1).fillRect(w - 14, 0, 14, GAME_H).fillRect(GAME_W - w, 0, 14, GAME_H);
    };
    draw();
    scene.tweens.add({ targets: st, k: 0, duration: 440, delay: 80, ease: 'Cubic.easeOut', onUpdate: draw, onComplete: () => g.destroy() });
  },
  portal(scene, o) {
    const g = scene.add.graphics().setScrollFactor(0).setDepth(DEPTHS.transition);
    const sw = swirl(scene).setScale(3.4);
    const st = { r: 0 };
    drawIris(g, 0, o.color, 0xc79cff);
    scene.tweens.add({ targets: sw, scale: 0, alpha: 0, angle: -300, duration: 520, delay: 60, ease: 'Cubic.easeOut', onComplete: () => sw.destroy() });
    scene.tweens.add({ targets: st, r: R_MAX, duration: 520, delay: 60, ease: 'Cubic.easeOut', onUpdate: () => drawIris(g, st.r, o.color, 0xc79cff), onComplete: () => g.destroy() });
  },
  stars(scene, o) {
    PlaceholderFactory.ensure(scene, 'sc_burst');
    const r = scene.add.rectangle(0, 0, GAME_W, GAME_H, o.color, 1).setOrigin(0).setScrollFactor(0).setDepth(DEPTHS.transition);
    const b = scene.add.image(CX, CY, 'sc_burst').setScrollFactor(0).setDepth(DEPTHS.transition + 1).setBlendMode('ADD').setTint(0xffe08a).setScale(5).setAngle(50);
    scene.tweens.add({ targets: b, scale: 8, alpha: 0, angle: 110, duration: 520, delay: 60, ease: 'Cubic.easeOut', onComplete: () => b.destroy() });
    scene.tweens.add({ targets: r, alpha: 0, duration: 480, delay: 60, ease: 'Cubic.easeOut', onComplete: () => r.destroy() });
  },
  fade(scene, o) {
    const r = scene.add.rectangle(0, 0, GAME_W, GAME_H, o.color, 1).setOrigin(0).setScrollFactor(0).setDepth(DEPTHS.transition);
    scene.tweens.add({ targets: r, alpha: 0, duration: 520, delay: 60, ease: 'Sine.easeOut', onComplete: () => r.destroy() });
  },
};

let pending = null;

const Transitions = {
  busy: new WeakSet(),
  styles: Object.keys(OUT),
  /** último estilo usado (QA) */
  last: null,

  /**
   * Sale de `scene` y arranca `key` con `data`.
   * @param {Phaser.Scene} scene escena actual
   * @param {string} key escena destino
   * @param {object} [data]
   * @param {{style?: string, color?: number}} [opts] estilo forzado (por defecto, según el destino)
   */
  go(scene, key, data = {}, opts = {}) {
    if (this.busy.has(scene)) return;
    this.busy.add(scene);
    scene.input.enabled = false;
    const o = { ...pick(scene, key, data) };
    for (const k of Object.keys(opts || {})) if (opts[k] != null) o[k] = opts[k];
    if (!OUT[o.style]) o.style = 'wipe';
    pending = o;
    this.last = { ...o, to: key };
    const done = () => {
      this.busy.delete(scene);
      // INTEGRACIÓN 3.0: si la escena de destino tiene que cargar su fondo (carga perezosa) pasan unos
      // fotogramas sin nada en pantalla: el lienzo se limpia con el color de la cortina, no con el azul cielo
      try {
        const c = o.color ?? WIPE_COLOR; // todas las salidas terminan cubriendo la pantalla con o.color
        scene.game.config.backgroundColor.setTo((c >> 16) & 255, (c >> 8) & 255, c & 255);
      } catch (e) {
        /* sin color de limpieza: da igual */
      }
      scene.scene.start(key, data);
    };
    try {
      OUT[o.style](scene, o, done);
    } catch (e) {
      console.warn('[Transitions]', e);
      done();
    }
  },

  /** Entrada: termina la transición con el estilo con el que se salió (o `opts.style`) */
  enter(scene, opts = {}) {
    const o = { style: 'wipe', color: WIPE_COLOR, ...(pending || {}), ...opts };
    pending = null;
    try {
      (IN[o.style] || IN.wipe)(scene, o);
    } catch (e) {
      console.warn('[Transitions]', e);
    }
  },
};

export default Transitions;
export { Transitions };
