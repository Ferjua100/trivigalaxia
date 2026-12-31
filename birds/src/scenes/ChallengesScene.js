// Escena de DESAFÍOS ESPECIALES ('Challenges') — dueño: agente missions-ui.
// Columna izquierda: los 5 tipos (Contrarreloj, Precisión, Un solo lanzamiento, Tablas concretas,
// Supervivencia) con sus medallas conseguidas. Derecha: tarjetas de los desafíos del tipo elegido con
// medallas (bronce/plata/oro), mejor resultado, objetivos de cada medalla, premio y botón Jugar.
// Desbloqueo: el primero de cada tipo está abierto; el resto pide una medalla en el anterior.
// Juega con Game {mode:'challenge', challengeId, worldId} (el mundo solo da fondo y música).
//
// También registra el ARTE PROCEDURAL de los desafíos (respaldo con la misma clave que el arte de
// Higgsfield: si llega al manifest, la imagen lo sustituye sola):
//   icon_challenge, icon_medal_bronze, icon_medal_silver, icon_medal_gold, fx_target (diana),
//   icon_ch_time, icon_ch_precision, icon_ch_oneshot, icon_ch_tables, icon_ch_survival
// ensureChallengeArt(scene) las garantiza antes de usarlas (la usan también ChallengeSystem, Menú, Victoria…).
import { GAME_W, GAME_H, COLORS, FONTS, DEPTHS } from '../config/constants.js';
import SaveManager from '../core/SaveManager.js';
import AudioManager from '../core/AudioManager.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import { CHALLENGES, CHALLENGE_TYPES, TYPE_ORDER, MEDALS, MEDAL_INFO, getChallenge, challengesOfType, formatMetric, medalGoalText } from '../data/challenges.js';
import { getCosmetic } from '../data/cosmetics.js';
import { makeItemThumb } from '../ui/shop/ItemVisual.js';
import TopBar, { fitImage } from '../ui/TopBar.js';
import Button from '../ui/Button.js';
import Theme from '../ui/Theme.js';
import Toast from '../ui/Toast.js';
import Transitions from '../ui/Transitions.js';

// ---------------------------------------------------------------------------
// Arte procedural (estilo "glossy cartoon": degradado, contorno marrón grueso, brillo y luz de borde)
// ---------------------------------------------------------------------------
const OUT = '#3B2414';

function gloss(ctx, top, bottom, y0, y1, lw = 7) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fill();
  if (lw) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = lw;
    ctx.strokeStyle = OUT;
    ctx.stroke();
  }
}

function shine(ctx, x, y, rx, ry, a = 0.55, rot = -0.5) {
  ctx.save();
  ctx.fillStyle = `rgba(255,255,255,${a})`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

function star(ctx, cx, cy, outer, inner, n = 5) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
}

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Medalla con cinta: colores [claro, oscuro] del disco y color de la cinta */
function medal(ctx, S, light, dark, ribbon) {
  // cinta en V
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(S * 0.3, S * 0.02);
  ctx.lineTo(S * 0.46, S * 0.02);
  ctx.lineTo(S * 0.56, S * 0.42);
  ctx.lineTo(S * 0.42, S * 0.46);
  ctx.closePath();
  gloss(ctx, ribbon, '#8E2430', 0, S * 0.5, 5);
  ctx.beginPath();
  ctx.moveTo(S * 0.7, S * 0.02);
  ctx.lineTo(S * 0.54, S * 0.02);
  ctx.lineTo(S * 0.44, S * 0.42);
  ctx.lineTo(S * 0.58, S * 0.46);
  ctx.closePath();
  gloss(ctx, '#4FC3F7', '#1F5AA6', 0, S * 0.5, 5);
  ctx.restore();
  // disco
  const cx = S / 2,
    cy = S * 0.64,
    r = S * 0.32;
  circle(ctx, cx, cy, r);
  gloss(ctx, light, dark, cy - r, cy + r, 7);
  circle(ctx, cx, cy, r * 0.74);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(59,36,20,0.45)';
  ctx.stroke();
  star(ctx, cx, cy + 2, r * 0.56, r * 0.24);
  gloss(ctx, '#FFFFFF', light, cy - r * 0.6, cy + r * 0.6, 4);
  shine(ctx, cx - r * 0.38, cy - r * 0.45, r * 0.32, r * 0.16, 0.6);
}

const ART = {
  icon_medal_gold: (ctx, S) => medal(ctx, S, '#FFE38A', '#D99A10', '#FF5A5F'),
  icon_medal_silver: (ctx, S) => medal(ctx, S, '#F3F7FB', '#8E9BB0', '#FF5A5F'),
  icon_medal_bronze: (ctx, S) => medal(ctx, S, '#F2B27A', '#A85A20', '#FF5A5F'),

  /** Diana (también la textura de las dianas flotantes de Precisión) */
  fx_target: (ctx, S) => {
    const cx = S / 2,
      cy = S / 2;
    const rings = [
      [0.46, '#FF6B6B', '#C0262D'],
      [0.36, '#FFFFFF', '#D9DEE6'],
      [0.26, '#FF6B6B', '#C0262D'],
      [0.16, '#FFFFFF', '#D9DEE6'],
      [0.08, '#FFD54F', '#E09A00'],
    ];
    rings.forEach(([f, a, b], i) => {
      circle(ctx, cx, cy, S * f);
      gloss(ctx, a, b, cy - S * f, cy + S * f, i === 0 ? 7 : 3);
    });
    // luz de borde abajo y brillo arriba
    ctx.save();
    circle(ctx, cx, cy, S * 0.43);
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.setLineDash([S * 0.2, S * 0.5]);
    ctx.lineDashOffset = S * 0.9;
    ctx.stroke();
    ctx.restore();
    shine(ctx, cx - S * 0.18, cy - S * 0.22, S * 0.15, S * 0.07, 0.55);
  },

  icon_ch_time: (ctx, S) => {
    const cx = S / 2,
      cy = S * 0.57,
      r = S * 0.36;
    // botón y asa
    rrect(ctx, cx - S * 0.08, S * 0.06, S * 0.16, S * 0.12, 5);
    gloss(ctx, '#FFD54F', '#E09A00', S * 0.06, S * 0.18, 5);
    circle(ctx, cx, cy, r);
    gloss(ctx, '#FFB74D', '#E65100', cy - r, cy + r, 7);
    circle(ctx, cx, cy, r * 0.78);
    gloss(ctx, '#FFFFFF', '#E3ECF5', cy - r, cy + r, 4);
    // marcas
    ctx.strokeStyle = OUT;
    ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.lineWidth = i % 3 === 0 ? 5 : 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62);
      ctx.lineTo(cx + Math.cos(a) * r * 0.72, cy + Math.sin(a) * r * 0.72);
      ctx.stroke();
    }
    // sector "tiempo pasado"
    ctx.fillStyle = 'rgba(255,90,95,0.35)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r * 0.58, -Math.PI / 2, Math.PI * 0.15);
    ctx.closePath();
    ctx.fill();
    // agujas
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, cy - r * 0.55);
    ctx.stroke();
    ctx.strokeStyle = '#E53935';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(Math.PI * 0.15) * r * 0.5, cy + Math.sin(Math.PI * 0.15) * r * 0.5);
    ctx.stroke();
    circle(ctx, cx, cy, 5);
    ctx.fillStyle = OUT;
    ctx.fill();
    shine(ctx, cx - r * 0.45, cy - r * 0.55, r * 0.3, r * 0.12, 0.6);
  },

  icon_ch_precision: (ctx, S) => {
    ART.fx_target(ctx, S);
    // flecha clavada en el centro
    ctx.save();
    ctx.translate(S / 2, S / 2);
    ctx.rotate(-0.75);
    rrect(ctx, 0, -5, S * 0.5, 10, 4);
    gloss(ctx, '#C8A165', '#8D6E4C', -5, 5, 4);
    ctx.beginPath();
    ctx.moveTo(S * 0.42, -5);
    ctx.lineTo(S * 0.56, -16);
    ctx.lineTo(S * 0.56, 16);
    ctx.lineTo(S * 0.42, 5);
    ctx.closePath();
    gloss(ctx, '#4FC3F7', '#1F5AA6', -16, 16, 4);
    ctx.restore();
  },

  icon_ch_oneshot: (ctx, S) => {
    // tirachinas en Y con el número 1
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(S * 0.44, S * 0.95);
    ctx.lineTo(S * 0.56, S * 0.95);
    ctx.lineTo(S * 0.56, S * 0.62);
    ctx.lineTo(S * 0.82, S * 0.2);
    ctx.lineTo(S * 0.7, S * 0.14);
    ctx.lineTo(S * 0.5, S * 0.48);
    ctx.lineTo(S * 0.3, S * 0.14);
    ctx.lineTo(S * 0.18, S * 0.2);
    ctx.lineTo(S * 0.44, S * 0.62);
    ctx.closePath();
    gloss(ctx, '#D7A86E', '#8D5524', S * 0.1, S * 0.95, 6);
    ctx.restore();
    // goma
    ctx.strokeStyle = '#5D3A1A';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(S * 0.22, S * 0.2);
    ctx.quadraticCurveTo(S * 0.5, S * 0.42, S * 0.78, S * 0.2);
    ctx.stroke();
    // medallón con "1"
    circle(ctx, S * 0.5, S * 0.33, S * 0.2);
    gloss(ctx, '#C9A8FF', '#6B3FB0', S * 0.13, S * 0.53, 6);
    ctx.font = `bold ${Math.round(S * 0.3)}px Arial Black, Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = OUT;
    ctx.strokeText('1', S * 0.5, S * 0.345);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('1', S * 0.5, S * 0.345);
    shine(ctx, S * 0.42, S * 0.22, S * 0.07, S * 0.035, 0.6);
  },

  icon_ch_tables: (ctx, S) => {
    rrect(ctx, S * 0.1, S * 0.1, S * 0.8, S * 0.8, S * 0.2);
    gloss(ctx, '#64FFDA', '#15907E', S * 0.1, S * 0.9, 7);
    ctx.save();
    ctx.translate(S / 2, S / 2);
    ctx.rotate(Math.PI / 4);
    for (const rot of [0, Math.PI / 2]) {
      ctx.save();
      ctx.rotate(rot);
      rrect(ctx, -S * 0.3, -S * 0.08, S * 0.6, S * 0.16, S * 0.07);
      gloss(ctx, '#FFFFFF', '#E0F2F1', -S * 0.08, S * 0.08, 5);
      ctx.restore();
    }
    ctx.restore();
    shine(ctx, S * 0.3, S * 0.22, S * 0.14, S * 0.05, 0.55);
  },

  icon_ch_survival: (ctx, S) => {
    // escudo con un corazón
    const cx = S / 2;
    ctx.beginPath();
    ctx.moveTo(cx, S * 0.06);
    ctx.quadraticCurveTo(S * 0.72, S * 0.16, S * 0.88, S * 0.14);
    ctx.quadraticCurveTo(S * 0.9, S * 0.66, cx, S * 0.95);
    ctx.quadraticCurveTo(S * 0.1, S * 0.66, S * 0.12, S * 0.14);
    ctx.quadraticCurveTo(S * 0.28, S * 0.16, cx, S * 0.06);
    ctx.closePath();
    gloss(ctx, '#82C4FF', '#1F5AA6', S * 0.06, S * 0.95, 7);
    const hy = S * 0.48;
    ctx.beginPath();
    ctx.moveTo(cx, hy + S * 0.22);
    ctx.bezierCurveTo(cx - S * 0.34, hy, cx - S * 0.2, hy - S * 0.24, cx, hy - S * 0.08);
    ctx.bezierCurveTo(cx + S * 0.2, hy - S * 0.24, cx + S * 0.34, hy, cx, hy + S * 0.22);
    ctx.closePath();
    gloss(ctx, '#FF8A80', '#D32F2F', hy - S * 0.2, hy + S * 0.22, 5);
    shine(ctx, cx - S * 0.1, hy - S * 0.08, S * 0.06, S * 0.03, 0.7);
    shine(ctx, S * 0.32, S * 0.22, S * 0.1, S * 0.04, 0.5);
  },

  /** Icono general de Desafíos: trofeo con un rayo */
  icon_challenge: (ctx, S) => {
    const cx = S / 2;
    // asas
    ctx.lineWidth = 9;
    ctx.strokeStyle = OUT;
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + d * S * 0.3, S * 0.34, S * 0.12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#FFC93C';
      ctx.stroke();
      ctx.lineWidth = 9;
      ctx.strokeStyle = OUT;
    }
    // copa
    ctx.beginPath();
    ctx.moveTo(S * 0.22, S * 0.14);
    ctx.lineTo(S * 0.78, S * 0.14);
    ctx.quadraticCurveTo(S * 0.78, S * 0.6, cx, S * 0.64);
    ctx.quadraticCurveTo(S * 0.22, S * 0.6, S * 0.22, S * 0.14);
    ctx.closePath();
    gloss(ctx, '#FFE38A', '#D99A10', S * 0.14, S * 0.64, 6);
    // pie
    rrect(ctx, S * 0.43, S * 0.62, S * 0.14, S * 0.14, 4);
    gloss(ctx, '#FFD54F', '#C78A00', S * 0.62, S * 0.76, 5);
    rrect(ctx, S * 0.26, S * 0.76, S * 0.48, S * 0.16, 8);
    gloss(ctx, '#B0703C', '#6D3F1A', S * 0.76, S * 0.92, 5);
    // rayo
    ctx.beginPath();
    ctx.moveTo(S * 0.54, S * 0.2);
    ctx.lineTo(S * 0.4, S * 0.4);
    ctx.lineTo(S * 0.5, S * 0.4);
    ctx.lineTo(S * 0.44, S * 0.56);
    ctx.lineTo(S * 0.62, S * 0.33);
    ctx.lineTo(S * 0.52, S * 0.33);
    ctx.closePath();
    gloss(ctx, '#FFFFFF', '#FFF59D', S * 0.2, S * 0.56, 4);
    shine(ctx, S * 0.32, S * 0.24, S * 0.06, S * 0.03, 0.7);
  },
};

export const CHALLENGE_ART_KEYS = Object.keys(ART);

for (const [key, fn] of Object.entries(ART)) {
  PlaceholderFactory.registerGenerator(key, (scene, k, U) => U.canvasTex(scene, k, 128, 128, (ctx, w) => fn(ctx, w)));
}

/** Garantiza las texturas de los desafíos (arte del manifest si existe; si no, el dibujo de arriba) */
export function ensureChallengeArt(scene) {
  for (const k of CHALLENGE_ART_KEYS) PlaceholderFactory.ensure(scene, k);
}

// ---------------------------------------------------------------------------
// Consultas de progreso de desafíos (solo leen el guardado)
// ---------------------------------------------------------------------------
export function challengeBest(id) {
  const ch = (SaveManager.get().challenges || {}).best || {};
  return ch[id] || null;
}

export function challengeMedal(id) {
  const b = challengeBest(id);
  return b ? Math.max(0, Math.min(3, Number(b.medal ?? b.stars) || 0)) : 0;
}

export function isChallengeUnlocked(id) {
  const ch = getChallenge(id);
  if (!ch) return false;
  if (SaveManager.get().progress && SaveManager.get().progress.unlockAll) return true;
  return !ch.unlockAfter || challengeMedal(ch.unlockAfter) > 0;
}

/** Medallas totales {bronze, silver, gold, any, total} (cada desafío cuenta su mejor medalla) */
export function medalCounts(type = null) {
  const out = { bronze: 0, silver: 0, gold: 0, any: 0, total: 0 };
  for (const c of CHALLENGES) {
    if (type && c.type !== type) continue;
    out.total++;
    const m = challengeMedal(c.id);
    if (m > 0) {
      out.any++;
      out[MEDALS[m]]++;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Escena
// ---------------------------------------------------------------------------
const LIST_X = 215;
const AREA_L = 420;
const AREA_R = GAME_W - 30;

export default class ChallengesScene extends Phaser.Scene {
  constructor() {
    super('Challenges');
  }

  init(data = {}) {
    const ch = data.challengeId ? getChallenge(data.challengeId) : null;
    this.type = (ch && ch.type) || data.type || this.registry.get('mb_challenge_type') || 'time';
    if (!CHALLENGE_TYPES[this.type]) this.type = 'time';
    this.focusId = ch ? ch.id : null;
  }

  create() {
    ensureChallengeArt(this);
    const save = SaveManager.get();
    // fondo: degradado cálido + ilustración tenue + rayos
    const g = this.add.graphics();
    g.fillGradientStyle(0xff9a3c, 0xff9a3c, 0x7e57c2, 0x7e57c2, 1);
    g.fillRect(0, 0, GAME_W, GAME_H);
    if (this.textures.exists('title_art')) {
      const bg = this.add.image(GAME_W / 2, GAME_H / 2, 'title_art').setAlpha(0.16);
      bg.setScale(Math.max(GAME_W / bg.width, GAME_H / bg.height));
    }
    const rays = this.add.graphics({ x: GAME_W * 0.62, y: GAME_H * 0.55 });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      rays.fillStyle(0xffffff, 0.06);
      rays.slice(0, 0, 1300, a, a + 0.16, false);
      rays.fillPath();
    }
    this.tweens.add({ targets: rays, angle: 360, duration: 60000, repeat: -1 });

    this.topBar = new TopBar(this, { title: 'Desafíos', back: 'Menu', coins: save.player.coins, ribbonColor: 0xff8a00 });
    // total de medallas (arriba a la derecha, junto a las monedas)
    const mc = medalCounts();
    this.makeMedalPill(GAME_W - 400, 62, mc);

    this.typeButtons = {};
    TYPE_ORDER.forEach((t, i) => this.makeTypeButton(t, i));
    this.content = null;
    this.showType(this.type, false);
    Transitions.enter(this);
    AudioManager.playMusic('menu');
  }

  makeMedalPill(x, y, mc) {
    const c = this.add.container(x, y).setDepth(DEPTHS.hud);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.25).fillRoundedRect(-150, -26, 300, 64, 32);
    g.fillStyle(COLORS.border, 1).fillRoundedRect(-154, -34, 308, 68, 34);
    g.fillStyle(COLORS.panel, 1).fillRoundedRect(-150, -30, 300, 60, 30);
    c.add(g);
    ['gold', 'silver', 'bronze'].forEach((m, i) => {
      const xx = -100 + i * 95;
      c.add(fitImage(this.add.image(xx, -2, MEDAL_INFO[m].icon), 50));
      c.add(this.add.text(xx + 22, 2, String(mc[m]), { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '28px', color: '#2B2D42' }).setOrigin(0, 0.5));
    });
    this.medalPill = c;
  }

  makeTypeButton(type, i) {
    const t = CHALLENGE_TYPES[type];
    const y = 210 + i * 132;
    const c = this.add.container(LIST_X, y);
    const w = 360,
      h = 116;
    const g = this.add.graphics();
    c.add(g);
    c.g = g;
    c.w = w;
    c.h = h;
    c.def = t;
    const icon = fitImage(this.add.image(-w / 2 + 62, -2, t.icon), 86);
    c.add(icon);
    const name = this.add.text(-w / 2 + 116, -18, t.short, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '32px', color: '#FFFFFF', stroke: '#3B2414', strokeThickness: 6 }).setOrigin(0, 0.5);
    if (name.width > w - 132) name.setScale((w - 132) / name.width);
    c.add(name);
    // mini medallas (la mejor de cada desafío) + recuento
    const mc = medalCounts(type);
    const list = challengesOfType(type);
    list.forEach((ch, k) => {
      const m = challengeMedal(ch.id);
      const im = fitImage(this.add.image(-w / 2 + 130 + k * 32, 24, m ? MEDAL_INFO[MEDALS[m]].icon : 'icon_medal_bronze'), 32);
      if (!m) im.setTint(0x3b3550).setAlpha(0.45);
      c.add(im);
    });
    const sub = this.add.text(-w / 2 + 120 + list.length * 32, 24, `${mc.any}/${mc.total}`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '24px', color: '#FFF6E5', stroke: '#3B2414', strokeThickness: 4 }).setOrigin(0, 0.5);
    c.add(sub);
    c.setSize(w, h);
    c.setInteractive({ useHandCursor: true });
    c.on('pointerdown', () => this.tweens.add({ targets: c, scale: 0.95, duration: 70 }));
    c.on('pointerout', () => this.tweens.add({ targets: c, scale: 1, duration: 100 }));
    c.on('pointerup', () => {
      this.tweens.add({ targets: c, scale: 1, duration: 100 });
      if (this.type !== type) {
        AudioManager.play('click');
        this.showType(type);
      }
    });
    c.setAlpha(0);
    c.x -= 60;
    this.tweens.add({ targets: c, alpha: 1, x: LIST_X, duration: 320, delay: 80 + i * 60, ease: 'Back.easeOut' });
    this.typeButtons[type] = c;
  }

  drawTypeButton(c, selected) {
    const { g, w, h, def } = c;
    g.clear();
    g.fillStyle(0x000000, 0.25).fillRoundedRect(-w / 2, -h / 2 + 8, w, h, 28);
    g.fillStyle(selected ? 0xffffff : COLORS.border, 1).fillRoundedRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12, 32);
    g.fillStyle(def.dark, 1).fillRoundedRect(-w / 2, -h / 2 + 4, w, h - 4, 26);
    g.fillStyle(def.color, 1).fillRoundedRect(-w / 2, -h / 2, w, h - 8, 26);
    g.fillStyle(0xffffff, 0.25).fillRoundedRect(-w / 2 + 14, -h / 2 + 6, w - 28, 18, 9);
    if (selected) {
      // flecha hacia las tarjetas
      g.fillStyle(0xffffff, 1).fillTriangle(w / 2 + 6, -18, w / 2 + 26, 0, w / 2 + 6, 18);
    }
  }

  showType(type, sound = true) {
    this.type = type;
    this.registry.set('mb_challenge_type', type);
    Object.entries(this.typeButtons).forEach(([k, c]) => {
      this.drawTypeButton(c, k === type);
      c.setDepth(k === type ? 2 : 1);
    });
    if (this.content) this.content.destroy();
    const root = this.add.container(0, 0);
    this.content = root;
    const t = CHALLENGE_TYPES[type];
    // cabecera del tipo
    const head = this.add.graphics();
    Theme.drawPanel(head, AREA_L, 148, AREA_R - AREA_L, 118, { radius: 26, fill: 0xfff6e5, borderWidth: 7, shadow: 8 });
    root.add(head);
    root.add(fitImage(this.add.image(AREA_L + 64, 207, t.icon), 84));
    root.add(this.add.text(AREA_L + 120, 178, t.name, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '36px', color: '#' + t.dark.toString(16).padStart(6, '0') }).setOrigin(0, 0.5));
    const desc = this.add.text(AREA_L + 120, 226, t.description, {
      fontFamily: FONTS.body,
      fontStyle: 'bold',
      fontSize: '23px',
      color: '#5D3A1A',
      wordWrap: { width: AREA_R - AREA_L - 150, useAdvancedWrap: true },
      lineSpacing: -4,
    }).setOrigin(0, 0.5);
    for (let fs = 22; desc.height > 66 && fs >= 17; fs--) desc.setFontSize(fs);
    root.add(desc);

    // tarjetas
    const list = challengesOfType(type);
    const n = list.length;
    const gap = 22;
    const cw = Math.min(330, (AREA_R - AREA_L - gap * (n - 1)) / n);
    const totalW = n * cw + (n - 1) * gap;
    const left = AREA_L + (AREA_R - AREA_L - totalW) / 2 + cw / 2;
    list.forEach((ch, i) => {
      const card = this.makeCard(ch, left + i * (cw + gap), 572, cw, 560, i);
      root.add(card);
    });
    root.setAlpha(0);
    this.tweens.add({ targets: root, alpha: 1, duration: 200 });
    if (sound) AudioManager.play('click');
  }

  makeCard(ch, x, y, w, h, i) {
    const t = CHALLENGE_TYPES[ch.type];
    const unlocked = isChallengeUnlocked(ch.id);
    const best = challengeBest(ch.id);
    const medalN = challengeMedal(ch.id);
    const c = this.add.container(x, y);
    const g = this.add.graphics();
    const focus = this.focusId === ch.id;
    Theme.drawPanel(g, -w / 2, -h / 2, w, h, {
      radius: 28,
      fill: unlocked ? COLORS.panel : 0xe3dacb,
      border: medalN === 3 ? MEDAL_INFO.gold.dark : focus ? t.dark : COLORS.border,
      borderWidth: 8,
      shadow: 12,
    });
    // franja de color del tipo
    g.fillStyle(unlocked ? t.color : COLORS.grey, 1).fillRoundedRect(-w / 2 + 8, -h / 2 + 8, w - 16, 70, { tl: 22, tr: 22, bl: 0, br: 0 });
    g.fillStyle(0xffffff, 0.25).fillRoundedRect(-w / 2 + 20, -h / 2 + 14, w - 40, 14, 7);
    c.add(g);
    // número
    const nb = this.add.graphics();
    nb.fillStyle(COLORS.border, 1).fillCircle(-w / 2 + 40, -h / 2 + 43, 27);
    nb.fillStyle(0xffffff, 1).fillCircle(-w / 2 + 40, -h / 2 + 43, 22);
    c.add(nb);
    c.add(this.add.text(-w / 2 + 40, -h / 2 + 42, String(i + 1), { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '28px', color: '#3B2414' }).setOrigin(0.5));
    const title = this.add
      .text(18, -h / 2 + 43, ch.name, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '26px', color: '#FFFFFF', stroke: '#3B2414', strokeThickness: 6, align: 'center', wordWrap: { width: w - 90, useAdvancedWrap: true }, lineSpacing: -8 })
      .setOrigin(0.5);
    if (title.height > 64) title.setFontSize(22);
    c.add(title);

    // medallas (bronce, plata, oro): encendidas las conseguidas
    ['bronze', 'silver', 'gold'].forEach((m, k) => {
      const got = medalN >= k + 1;
      const im = fitImage(this.add.image((k - 1) * (w * 0.27), -h / 2 + 140, MEDAL_INFO[m].icon), k === 2 ? 86 : 74);
      if (!got) im.setTint(0x40384f).setAlpha(0.42);
      else if (k + 1 === medalN) this.tweens.add({ targets: im, angle: { from: -6, to: 6 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      c.add(im);
    });

    // mejor resultado
    const metric = ch.medals.metric;
    const bestTxt = best && best.value != null ? `Mejor: ${formatMetric(metric, best.value)}` : unlocked ? '¡Todavía sin jugar!' : 'Bloqueado';
    const bt = this.add.text(0, -h / 2 + 210, bestTxt, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '25px', color: best ? '#2B2D42' : '#8A5A2B' }).setOrigin(0.5);
    if (bt.width > w - 30) bt.setScale((w - 30) / bt.width);
    c.add(bt);

    // objetivos de cada medalla
    const goalsTop = -h / 2 + 252;
    ['gold', 'silver', 'bronze'].forEach((m, k) => {
      const yy = goalsTop + k * 40;
      c.add(fitImage(this.add.image(-w / 2 + 34, yy, MEDAL_INFO[m].icon), 30));
      const gt = this.add.text(-w / 2 + 56, yy, `${MEDAL_INFO[m].name}: ${medalGoalText(ch, m)}`, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '19px', color: '#5D3A1A' }).setOrigin(0, 0.5);
      if (gt.width > w - 70) gt.setScale((w - 70) / gt.width);
      c.add(gt);
    });

    // premio del oro
    const gold = ch.rewards.gold;
    const ry = -h / 2 + 390;
    const rg = this.add.graphics();
    rg.fillStyle(0xfff0c2, 1).fillRoundedRect(-w / 2 + 16, ry - 26, w - 32, 52, 18);
    rg.lineStyle(3, 0xe0b04a, 1).strokeRoundedRect(-w / 2 + 16, ry - 26, w - 32, 52, 18);
    c.add(rg);
    let rx = -w / 2 + 34;
    c.add(fitImage(this.add.image(rx + 6, ry, 'icon_coin'), 32));
    const coinsAll = ch.rewards.bronze.coins + ch.rewards.silver.coins + gold.coins;
    const ct = this.add.text(rx + 28, ry, `hasta ${coinsAll}`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '21px', color: '#D99A10' }).setOrigin(0, 0.5);
    c.add(ct);
    if (gold.cosmetic) {
      const it = getCosmetic(gold.cosmetic);
      if (it) {
        const th = makeItemThumb(this, it, 44);
        th.setPosition(w / 2 - 44, ry);
        c.add(th);
        c.add(this.add.text(w / 2 - 74, ry, '+', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '26px', color: '#7E57C2' }).setOrigin(0.5));
      }
    }

    // botón
    const by = h / 2 - 66;
    if (unlocked) {
      const btn = new Button(this, 0, by, {
        text: best ? 'Otra vez' : 'Jugar',
        width: Math.min(250, w - 40),
        height: 92,
        color: best ? 'primary' : 'ok',
        drawIcon: 'play',
        fontSize: 34,
        onClick: () => this.play(ch),
      });
      c.add(btn);
      if (!best) this.tweens.add({ targets: btn, scale: 1.05, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    } else {
      const lock = fitImage(this.add.image(0, by - 26, 'icon_lock'), 58);
      c.add(lock);
      const prev = getChallenge(ch.unlockAfter);
      const lt = this.add
        .text(0, by + 10, prev ? `Gana una medalla en\n"${prev.name}"` : 'Bloqueado', { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '18px', color: '#5D3A1A', align: 'center', lineSpacing: -2 })
        .setOrigin(0.5, 0);
      if (lt.width > w - 24) lt.setScale((w - 24) / lt.width);
      c.add(lt);
      // la tarjeta entera responde con un aviso
      const hit = this.add.zone(0, 0, w, h).setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => {
        AudioManager.play('wrong');
        this.tweens.add({ targets: c, x: x + 10, duration: 50, yoyo: true, repeat: 3, onComplete: () => (c.x = x) });
        Toast.show(this, prev ? `Primero gana una medalla en "${prev.name}"` : 'Desafío bloqueado', { icon: 'icon_lock', color: COLORS.enemy });
      });
      c.add(hit);
    }

    c.setScale(0.85).setAlpha(0);
    this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 300, delay: 60 + i * 70, ease: 'Back.easeOut' });
    return c;
  }

  play(ch) {
    if (!isChallengeUnlocked(ch.id)) return;
    Transitions.go(this, 'Game', { mode: 'challenge', challengeId: ch.id, worldId: ch.worldId || 1, levelIndex: 0 });
  }
}
