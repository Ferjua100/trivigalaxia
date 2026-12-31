// Avisos de ataque ("telegrafía") para jefes, enemigos y mecánicas (EXPANSIÓN 2.0).
// Siempre se avisa ANTES de que pase algo: un niño debe ver venir el ataque.
//   ring(scene, x, y, radius, {ms=1000, color=0xff5a5f, onDone})   círculo pulsante + "!" en el centro
//   arrow(scene, x1, y1, x2, y2, {ms=1000, color, onDone})          flecha que parpadea de A a B
//   banner(scene, text, {ms=1600, color='#FFFFFF', stroke='#4A148C', y=220})  rótulo grande en pantalla
//   eventBanner(scene, text, {ms, icon='icon_event', color, stroke, y=250})   3.0: cartel de EVENTO con icono
//        (primera línea = título grande; el resto = subtítulo). Lo usa systems/EventsSystem.js.
// Devuelven {cancel()} — onDone se llama al terminar (no si se cancela). Usan scene.time (se para en pausa).

import { DEPTHS, FONTS, GAME_W } from '../config/constants.js';

export function ring(scene, x, y, radius, { ms = 1000, color = 0xff5a5f, onDone = null } = {}) {
  const g = scene.add.graphics().setDepth(DEPTHS.fx + 5);
  const mark = scene.add
    .text(x, y, '!', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: `${Math.max(36, radius * 0.6)}px`, color: '#FFFFFF', stroke: '#2B2D42', strokeThickness: 8 })
    .setOrigin(0.5)
    .setDepth(DEPTHS.fx + 6);
  const o = { t: 0 };
  const tw = scene.tweens.add({
    targets: o,
    t: 1,
    duration: ms,
    onUpdate: () => {
      const pulse = 0.5 + 0.5 * Math.sin(o.t * Math.PI * 8);
      g.clear();
      g.fillStyle(color, 0.12 + 0.12 * pulse).fillCircle(x, y, radius);
      g.lineStyle(6, color, 0.6 + 0.4 * pulse).strokeCircle(x, y, radius * (1 - o.t * 0.15));
      g.lineStyle(3, 0xffffff, 0.5 * pulse).strokeCircle(x, y, radius * (1 - o.t) + 4);
      mark.setScale(1 + 0.2 * pulse);
    },
    onComplete: () => {
      cleanup();
      if (onDone) onDone();
    },
  });
  const cleanup = () => {
    if (g.scene) g.destroy();
    if (mark.scene) mark.destroy();
  };
  return {
    cancel() {
      tw.stop();
      cleanup();
    },
  };
}

export function arrow(scene, x1, y1, x2, y2, { ms = 1000, color = 0xff5a5f, onDone = null } = {}) {
  const g = scene.add.graphics().setDepth(DEPTHS.fx + 5);
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const o = { t: 0 };
  const tw = scene.tweens.add({
    targets: o,
    t: 1,
    duration: ms,
    onUpdate: () => {
      const on = Math.sin(o.t * Math.PI * 10) > -0.3;
      g.clear();
      if (!on) return;
      g.lineStyle(14, 0x2b2d42, 0.6).lineBetween(x1, y1, x2, y2);
      g.lineStyle(8, color, 0.95).lineBetween(x1, y1, x2, y2);
      const hx = x2,
        hy = y2,
        L = 34;
      const pts = [
        { x: hx, y: hy },
        { x: hx - Math.cos(ang - 0.5) * L, y: hy - Math.sin(ang - 0.5) * L },
        { x: hx - Math.cos(ang + 0.5) * L, y: hy - Math.sin(ang + 0.5) * L },
      ];
      g.fillStyle(color, 1).fillPoints(pts, true);
      g.lineStyle(4, 0x2b2d42, 0.8).strokePoints(pts, true);
    },
    onComplete: () => {
      if (g.scene) g.destroy();
      if (onDone) onDone();
    },
  });
  return {
    cancel() {
      tw.stop();
      if (g.scene) g.destroy();
    },
  };
}

export function banner(scene, text, { ms = 1600, color = '#FFFFFF', stroke = '#4A148C', y = 220, size = 64 } = {}) {
  const t = scene.add
    .text(GAME_W / 2, y, text, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: `${size}px`, color, stroke, strokeThickness: Math.round(size / 6), align: 'center' })
    .setOrigin(0.5)
    .setScrollFactor(0)
    .setDepth(DEPTHS.hud + 20)
    .setScale(0.2)
    .setAlpha(0);
  scene.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 320, ease: 'Back.easeOut' });
  const ev = scene.time.delayedCall(ms, () => scene.tweens.add({ targets: t, alpha: 0, y: y - 40, duration: 300, onComplete: () => t.destroy() }));
  return {
    text: t,
    cancel() {
      ev.remove(false);
      if (t.scene) t.destroy();
    },
  };
}

/**
 * Cartel de EVENTO (3.0): placa oscura con el icono de evento a la izquierda, título grande y subtítulo.
 * `text` = 'Título\nSubtítulo opcional'. Pegado a la pantalla; no bloquea la entrada.
 */
export function eventBanner(scene, text, { ms = 1600, icon = 'icon_event', color = '#FFFFFF', stroke = '#1A237E', y = 250, accent = 0xffc93c } = {}) {
  const [title, ...rest] = String(text || '').split('\n');
  const sub = rest.join(' ');
  const c = scene.add.container(GAME_W / 2, y).setScrollFactor(0).setDepth(DEPTHS.hud + 20);
  const t1 = scene.add.text(0, 0, title, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '58px', color, stroke, strokeThickness: 9 }).setOrigin(0, 0.5);
  const t2 = sub ? scene.add.text(0, 0, sub, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '30px', color: '#FFFFFF', stroke: '#2B2D42', strokeThickness: 5 }).setOrigin(0, 0.5) : null;
  const hasIcon = icon && scene.textures.exists(icon);
  const iconW = hasIcon ? 124 : 0;
  const textW = Math.max(t1.width, t2 ? t2.width : 0);
  const w = Math.min(GAME_W - 80, textW + iconW + 90);
  const h = t2 ? 150 : 116;
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.28).fillRoundedRect(-w / 2 + 4, -h / 2 + 10, w, h, 30);
  g.fillStyle(accent, 1).fillRoundedRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10, 34);
  g.fillStyle(0x1b2440, 0.94).fillRoundedRect(-w / 2, -h / 2, w, h, 30);
  g.fillStyle(0xffffff, 0.08).fillRoundedRect(-w / 2 + 14, -h / 2 + 8, w - 28, h * 0.32, 18);
  c.add(g);
  const tx = -w / 2 + 40 + iconW;
  t1.setPosition(tx, t2 ? -26 : 0);
  c.add(t1);
  if (t2) {
    t2.setPosition(tx + 2, 36);
    c.add(t2);
  }
  let ic = null;
  let icTween = null;
  if (hasIcon) {
    ic = scene.add.image(-w / 2 + 28 + iconW / 2, 0, icon);
    ic.setScale(112 / Math.max(ic.width, ic.height));
    c.add(ic);
    const k = ic.scale;
    icTween = scene.tweens.add({ targets: ic, scale: k * 1.12, angle: { from: -5, to: 5 }, duration: 260, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }
  c.setScale(0.2).setAlpha(0);
  scene.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 320, ease: 'Back.easeOut' });
  const kill = () => {
    if (icTween) icTween.stop();
    if (c.scene) c.destroy();
  };
  const ev = scene.time.delayedCall(ms, () => scene.tweens.add({ targets: c, alpha: 0, y: c.y - 40, duration: 300, onComplete: kill }));
  return {
    container: c,
    cancel() {
      ev.remove(false);
      scene.tweens.killTweensOf(c);
      kill();
    },
  };
}

export default { ring, arrow, banner, eventBanner };
