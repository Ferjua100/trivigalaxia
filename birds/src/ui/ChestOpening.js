// APERTURA DE COFRES 4.0 (agente chests-shop). Secuencia a pantalla completa, por encima de la escena que la llama:
//   1) el cofre cae con rebote · 2) SACUDIDAS cada vez más fuertes (más en las categorías altas) · 3) la tapa se
//   ENTREABRE (arte chest_<tier>_ajar) y se escapa un haz de luz · 4) ESTALLA abierto (chest_<tier>_open): destello,
//   rayos giratorios, partículas y sonido PROPIOS de la categoría (polvo, destellos de plata, monedas de oro, runas
//   épicas, cristales arcoíris legendarios + temblor de cámara) · 5) las recompensas salen UNA A UNA: cada una se
//   presenta en grande con el marco de su rareza y su sonido, y baja a la fila de premios · 6) botones.
// Tocar la pantalla adelanta el paso actual (nunca se pierde nada: el botín ya está aplicado y guardado).
//
// ChestOpening.play(scene, {
//   type | tier: 'wood'|'silver'|'gold'|'epic'|'legend'   ('legendary' 3.0 = 'legend'),
//   rewards: resultado de Chests.open() ({rewards: [...]})  — o el formato 1.0-3.0 {coins, gems, skin, cosmetic},
//   results: [resultados]        «abrir todos»: una sola apertura y un resumen con TODO lo conseguido,
//   actions: [{text, color, icon, width, onClick}]   botones extra (p. ej. «Abrir otro»); cierran la secuencia antes,
//   doneText: '¡Genial!', onDone,
// }) → {root, close(), advance(), state: () => 'intro'|'reveal'|'done', cards: () => [fichas]}
// ChestOpening.STYLE[tier] → {color, glow, tints, shakes, rays…} (lo reutiliza la escena de cofres)
// ChestOpening.rewardCard(scene, reward, {w, h}) → Container (ficha con marco de rareza; también para historiales)

import { GAME_W, GAME_H, COLORS, FONTS, DEPTHS } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import { getSkin, POWERUP_ITEMS } from '../data/shop.js';
import { getBird } from '../data/birds.js';
import Button from './Button.js';
import { chestKey } from './Badges.js';
import { makeBirdPreview } from './SkinRenderer.js';
import { getCosmetic, rarityOf, SLOT_INFO, RARITIES } from '../data/cosmetics.js';
import { makeItemThumb } from './shop/ItemVisual.js';
import Celebration from './shop/Celebration.js';

const fit = (img, size) => {
  const src = img.texture.getSourceImage();
  img.setScale(size / Math.max(src.width || 1, src.height || 1));
  return img;
};

const RAINBOW = [0xff5252, 0xffab40, 0xffee58, 0x69f0ae, 0x40c4ff, 0xb388ff, 0xff80ab];

/** Aspecto de cada categoría: color de luz, partículas, nº de sacudidas, rayos y fuerza del final */
export const STYLE = {
  wood: { name: 'Cofre de madera', color: 0xffd9a0, glow: 0xfff3b0, title: '#FFE0B2', tints: [0xffe0b2, 0xffcc80, 0xffffff], particle: 'fx_chest_dust', sparks: 14, shakes: 2, rays: 8, rayAlpha: 0.2, flash: 0.45, camera: 0, intro: 1 },
  silver: { name: 'Cofre de plata', color: 0xcfe8ff, glow: 0xe8f4ff, title: '#E3F2FD', tints: [0xffffff, 0xcfe8ff, 0x90caf9], particle: 'fx_chest_spark', sparks: 26, shakes: 2, rays: 10, rayAlpha: 0.26, flash: 0.55, camera: 0, intro: 1 },
  gold: { name: 'Cofre de oro', color: 0xffd54f, glow: 0xffecb3, title: '#FFC93C', tints: [0xffc93c, 0xfff59d, 0xffffff, 0xff8a00], particle: 'fx_chest_spark', sparks: 40, shakes: 3, rays: 12, rayAlpha: 0.34, flash: 0.7, camera: 0.004, coins: 14, intro: 1.1 },
  epic: { name: 'Cofre épico', color: 0xb388ff, glow: 0xd6b8ff, title: '#E1BEE7', tints: [0xb388ff, 0x80d8ff, 0xffffff, 0xea80fc], particle: 'fx_chest_rune', sparks: 46, shakes: 3, rays: 14, rayAlpha: 0.4, flash: 0.8, camera: 0.008, beam: true, intro: 1.25 },
  legend: { name: 'Cofre legendario', color: 0xfff1a8, glow: 0xffffff, title: '#FFF59D', tints: RAINBOW, particle: 'fx_chest_shard', sparks: 70, shakes: 4, rays: 18, rayAlpha: 0.5, flash: 1, camera: 0.014, beam: true, rainbow: true, confetti: true, intro: 1.45 },
};

const tierOf = (t) => (t === 'legendary' ? 'legend' : STYLE[t] ? t : 'wood');

/** Convierte cualquier formato de botín en una lista de fichas [{type, …}] */
function normalize(rewards) {
  if (!rewards) return [];
  if (Array.isArray(rewards.rewards)) return rewards.rewards.slice();
  const out = [];
  if (rewards.coins) out.push({ type: 'coins', amount: rewards.coins });
  if (rewards.gems) out.push({ type: 'gems', amount: rewards.gems });
  if (rewards.skin) out.push({ type: 'skin', id: rewards.skin });
  if (rewards.cosmetic && getCosmetic(rewards.cosmetic)) {
    const c = getCosmetic(rewards.cosmetic);
    out.push({ type: 'cosmetic', id: c.id, rarity: c.rarity || 'common', slot: c.slot, name: c.name });
  }
  return out;
}

/** «Abrir todos»: suma monedas, gemas, fragmentos y potenciadores; los cosméticos van uno a uno */
function merge(results) {
  const sum = { coins: 0, gems: 0, fragments: 0, dup: 0 };
  const power = {};
  const cos = [];
  for (const res of results) {
    for (const r of normalize(res)) {
      if (r.type === 'coins') {
        sum.coins += r.amount || 0;
        if (r.duplicate) {
          sum.dup += 1;
          sum.fragments += r.fragments || 0;
        }
      } else if (r.type === 'gems') sum.gems += r.amount || 0;
      else if (r.type === 'fragments') sum.fragments += r.amount || 0;
      else if (r.type === 'powerup') power[r.id] = { ...r, amount: ((power[r.id] || {}).amount || 0) + (r.amount || 1) };
      else cos.push(r);
    }
  }
  const out = [];
  if (sum.coins) out.push({ type: 'coins', amount: sum.coins, note: sum.dup ? `${sum.dup} ${sum.dup === 1 ? 'repetido' : 'repetidos'} incluidos` : '' });
  if (sum.gems) out.push({ type: 'gems', amount: sum.gems });
  if (sum.fragments) out.push({ type: 'fragments', amount: sum.fragments });
  out.push(...Object.values(power));
  const ord = (r) => (RARITIES[r.rarity] || RARITIES.common).order;
  out.push(...cos.sort((a, b) => ord(b) - ord(a)));
  return out;
}

/** Rareza «visual» de una ficha (las monedas y gemas usan un marco propio) */
function lookOf(r) {
  if (r.type === 'cosmetic') return RARITIES[r.rarity] || RARITIES.common;
  if (r.type === 'skin') return RARITIES.rare;
  if (r.type === 'coins') return { id: r.duplicate ? r.rarity || 'common' : 'coins', color: 0xffb300, dark: 0xb36b00, glow: 0xfff1a8, label: '' };
  if (r.type === 'gems') return { id: 'gems', color: 0x9c6ade, dark: 0x5b1fb0, glow: 0xd6b8ff, label: '' };
  if (r.type === 'fragments') return { id: 'fragments', color: 0xff8a3d, dark: 0xb4571f, glow: 0xffd3ac, label: '' };
  return { id: 'powerup', color: 0x3a8ee6, dark: 0x1f5aa6, glow: 0x9fd0ff, label: '' };
}

const CARD_W = 176;
const CARD_H = 206;

/** Ficha de una recompensa con el marco de su rareza */
export function rewardCard(scene, r, { w = CARD_W, h = CARD_H } = {}) {
  const c = scene.add.container(0, 0);
  const look = lookOf(r);
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.3).fillRoundedRect(-w / 2, -h / 2 + 8, w, h, 22);
  g.fillStyle(COLORS.border, 1).fillRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, 26);
  g.fillStyle(look.color, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 22);
  g.fillGradientStyle(look.glow, look.glow, look.color, look.color, 1);
  g.fillRect(-w / 2 + 8, -h / 2 + 8, w - 16, h - 74);
  g.fillStyle(0xffffff, 0.25).fillCircle(0, -h / 2 + 8 + (h - 74) * 0.48, Math.min(w, h - 74) * 0.4);
  g.fillStyle(COLORS.panel, 1).fillRoundedRect(-w / 2 + 8, h / 2 - 70, w - 16, 62, { tl: 0, tr: 0, bl: 16, br: 16 });
  g.fillStyle(0xffffff, 0.4).fillRoundedRect(-w / 2 + 12, -h / 2 + 11, w - 24, 9, 4);
  c.add(g);
  const cy = -h / 2 + 8 + (h - 74) / 2;
  const size = Math.min(w - 40, h - 96);
  let title = '';
  let sub = '';
  const icon = (key) => {
    PlaceholderFactory.ensure(scene, key);
    c.add(fit(scene.add.image(0, cy, key), size * 0.86));
  };
  if (r.type === 'cosmetic') {
    const cos = getCosmetic(r.id) || r;
    const th = makeItemThumb(scene, cos, size);
    th.setPosition(0, cy);
    c.add(th);
    title = cos.name || r.name || '';
    sub = `${(SLOT_INFO[cos.slot] || {}).single || 'Cosmético'} · ${look.label}`;
  } else if (r.type === 'skin') {
    const sk = getSkin(r.id);
    c.add(makeBirdPreview(scene, 0, cy, sk ? sk.birdId : 'red', r.id, size * 0.8));
    title = sk ? sk.name : 'Aspecto';
    sub = sk ? `para ${getBird(sk.birdId).name}` : '';
  } else if (r.type === 'coins') {
    icon('icon_coin');
    title = `+${r.amount}`;
    sub = r.duplicate ? `Repetido${r.fragments ? ` · +${r.fragments} frag.` : ''}` : r.note || (r.amount === 1 ? 'moneda' : 'monedas');
  } else if (r.type === 'gems') {
    icon('icon_gem');
    title = `+${r.amount}`;
    sub = r.amount === 1 ? 'gema' : 'gemas';
  } else if (r.type === 'fragments') {
    icon('icon_fragment4');
    title = `+${r.amount}`;
    sub = r.amount === 1 ? 'fragmento' : 'fragmentos';
  } else if (r.type === 'powerup') {
    const def = POWERUP_ITEMS.find((p) => p.id === r.id) || {};
    icon(def.icon || r.icon || 'icon_bolt');
    title = def.name || r.name || 'Potenciador';
    sub = r.amount > 1 ? `Potenciador ×${r.amount}` : 'Potenciador';
  }
  const big = r.type === 'coins' || r.type === 'gems' || r.type === 'fragments';
  const t = scene.add.text(0, h / 2 - 50, title, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: big ? '34px' : '22px', color: big ? `#${look.dark.toString(16).padStart(6, '0')}` : '#2B2D42' }).setOrigin(0.5);
  if (t.width > w - 22) t.setScale((w - 22) / t.width);
  const s = scene.add.text(0, h / 2 - 24, sub, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '16px', color: '#8A5A2B' }).setOrigin(0.5);
  if (s.width > w - 22) s.setScale((w - 22) / s.width);
  c.add([t, s]);
  // estrellitas de rareza
  if (r.type === 'cosmetic') {
    const n = { rare: 1, epic: 2, legendary: 3 }[look.id] || 0;
    for (let i = 0; i < n; i++) c.add(fit(scene.add.image(-w / 2 + 22 + i * 20, -h / 2 + 24, PlaceholderFactory.ensure(scene, 'icon_star')), 22));
  }
  // cintas: «¡Suerte!» (garantía del pity) y «Repetido»
  const ribbon = (text, color) => {
    const rc = scene.add.container(w / 2 - 40, -h / 2 + 22).setAngle(14);
    const rg = scene.add.graphics();
    rg.fillStyle(COLORS.border, 1).fillRoundedRect(-52, -16, 104, 32, 12);
    rg.fillStyle(color, 1).fillRoundedRect(-49, -13, 98, 26, 10);
    const rt = scene.add.text(0, 0, text, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '18px', color: '#FFFFFF' }).setOrigin(0.5);
    if (rt.width > 92) rt.setScale(92 / rt.width);
    rc.add([rg, rt]);
    c.add(rc);
  };
  if (r.pity) ribbon('¡Suerte!', 0x1e9e54);
  else if (r.type === 'cosmetic') ribbon('¡Nuevo!', 0xe53935);
  c.reward = r;
  c.look = look;
  c.setSize(w, h);
  return c;
}

const revealSound = (r) => {
  if (r.type === 'cosmetic') return `chest_reveal_${RARITIES[r.rarity] ? r.rarity : 'common'}`;
  if (r.type === 'skin') return 'chest_reveal_rare';
  if (r.type === 'powerup') return 'chest_reveal_common';
  return 'chest_coins';
};

const ChestOpening = {
  STYLE,
  rewardCard,
  normalize,
  merge,

  play(scene, { type, tier, rewards = null, results = null, onDone, actions = [], doneText = '¡Genial!' } = {}) {
    const T = tierOf(tier || type || (rewards && rewards.tier) || (results && results[0] && results[0].tier));
    const st = STYLE[T];
    const depth = DEPTHS.modal + 100;
    const root = scene.add.container(0, 0).setDepth(depth).setScrollFactor(0);
    const cx = GAME_W / 2;
    const cy = 470;
    const many = Array.isArray(results) && results.length > 1;
    const list = many ? merge(results) : normalize(results && results.length ? results[0] : rewards);
    scene.__modals = (scene.__modals || 0) + 1;

    const timers = [];
    const extras = []; // emisores y objetos fuera del contenedor
    const later = (ms, fn) => {
      const t = scene.time.delayedCall(ms, fn);
      timers.push(t);
      return t;
    };
    const key = (suffix) => {
      const k = `chest_${T}_${suffix}`;
      if (scene.textures.exists(k)) return k;
      return chestKey(scene, T, suffix !== 'closed');
    };
    ['fx_chest_ray', 'fx_chest_glow', 'fx_chest_spark', 'fx_chest_beam', 'fx_chest_rune', 'fx_chest_shard', 'fx_chest_dust', 'particle_star', 'icon_coin'].forEach((k) => PlaceholderFactory.ensure(scene, k));

    // ---- fondo
    const shade = scene.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x0b1630, 0.93).setInteractive();
    shade.on('pointerdown', (p, lx, ly, ev) => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      advance();
    });
    root.add(shade);
    shade.setAlpha(0);
    scene.tweens.add({ targets: shade, alpha: 1, duration: 220 });

    const title = scene.add
      .text(cx, 76, many ? `${st.name} ×${results.length}` : st.name, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '58px', color: st.title, stroke: '#3B2414', strokeThickness: 12 })
      .setOrigin(0.5);
    root.add(title);

    // ---- luz: resplandor, rayos giratorios y haz
    const glow = fit(scene.add.image(cx, cy, 'fx_chest_glow'), 520).setTint(st.color).setAlpha(0.22).setBlendMode(Phaser.BlendModes.ADD);
    root.add(glow);
    const rays = scene.add.container(cx, cy).setAlpha(0);
    for (let i = 0; i < st.rays; i++) {
      const ray = scene.add.image(0, 0, 'fx_chest_ray').setOrigin(0.5, 1).setBlendMode(Phaser.BlendModes.ADD);
      ray.setAngle((i / st.rays) * 360).setScale(1.3 + (i % 2) * 0.5, 2.6 + (i % 3) * 0.5);
      ray.setTint(st.rainbow ? RAINBOW[i % RAINBOW.length] : st.color).setAlpha(st.rayAlpha);
      rays.add(ray);
    }
    root.add(rays);
    const raySpin = scene.tweens.add({ targets: rays, angle: 360, duration: 18000, repeat: -1 });
    const beam = scene.add.image(cx, cy - 20, 'fx_chest_beam').setOrigin(0.5, 1).setTint(st.color).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setScale(0.5, 0.2);
    root.add(beam);
    const glowPulse = scene.tweens.add({ targets: glow, scale: glow.scale * 1.12, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // ---- cofre
    const chest = fit(scene.add.image(cx, cy, key('closed')), 300);
    const base = chest.scale;
    chest.setScale(base * 0.2).setAlpha(0);
    chest.y = cy - 420;
    root.add(chest);
    const hint = scene.add.text(cx, cy + 215, 'Toca para abrir más rápido', { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '24px', color: '#FFFFFF' }).setOrigin(0.5).setAlpha(0);
    root.add(hint);
    scene.tweens.add({ targets: hint, alpha: 0.7, duration: 400, delay: 500 });

    const cardLayer = scene.add.container(0, 0);
    root.add(cardLayer);

    let phase = 'intro';
    let finished = false;
    const buttons = [];
    const cards = [];
    let revealIdx = 0;
    let revealTimer = null;
    let flying = null;

    const burstParticles = (x, y, n, cfg = {}) => {
      const e = scene.add.particles(x, y, cfg.tex || st.particle, {
        speed: { min: 220, max: 720 },
        angle: { min: 200, max: 340 },
        lifespan: { min: 900, max: 1500 },
        scale: { start: cfg.scale || 0.9, end: 0 },
        rotate: { start: 0, end: 360 },
        gravityY: 620,
        tint: cfg.tints || st.tints,
        blendMode: cfg.add === false ? 'NORMAL' : 'ADD',
        emitting: false,
        ...(cfg.extra || {}),
      });
      e.setDepth(depth + 1).setScrollFactor(0);
      e.explode(n);
      extras.push(e);
      later(1800, () => e.active && e.destroy());
      return e;
    };

    // ---- 1) caída con rebote
    scene.tweens.add({ targets: chest, y: cy, scale: base, alpha: 1, duration: 520, ease: 'Bounce.easeOut' });
    AudioManager.play('whoosh');
    later(430, () => {
      AudioManager.play('chest_shake', { intensity: 0.5 });
      if (T === 'wood') burstParticles(cx, cy + 110, 8, { tex: 'fx_chest_dust', add: false, scale: 1.4, extra: { speed: { min: 60, max: 180 }, angle: { min: 180, max: 360 }, gravityY: -40, lifespan: 700 } });
    });

    // ---- 2) sacudidas crecientes
    const k = st.intro;
    let t = 760;
    for (let i = 0; i < st.shakes; i++) {
      const a = 5 + i * 4;
      const at = t;
      later(at, () => {
        if (phase !== 'intro') return;
        AudioManager.play('chest_shake', { intensity: 0.45 + i * 0.2 });
        scene.tweens.add({ targets: chest, angle: { from: -a, to: a }, duration: 55, yoyo: true, repeat: 2 + i, onComplete: () => chest.setAngle(0) });
        scene.tweens.add({ targets: chest, scaleY: base * 0.9, scaleX: base * 1.07, duration: 90, yoyo: true });
        scene.tweens.add({ targets: glow, alpha: 0.3 + i * 0.1, duration: 150 });
        if (i >= 1) burstParticles(cx + (i % 2 ? 70 : -70), cy - 40, 4 + i * 2, { tex: 'fx_chest_spark', scale: 0.5, extra: { speed: { min: 80, max: 260 }, gravityY: 200, lifespan: 600 } });
      });
      t += Math.round(400 * k);
    }
    // ---- 3) tapa entreabierta: se escapa la luz
    const ajarAt = t;
    later(ajarAt, () => {
      if (phase !== 'intro') return;
      chest.setTexture(key('ajar'));
      fit(chest, 310);
      AudioManager.play('chest_creak', { intensity: 0.8 });
      scene.tweens.add({ targets: beam, alpha: 0.75, scaleX: 0.9, scaleY: 0.75, duration: Math.round(360 * k), ease: 'Sine.easeOut' });
      scene.tweens.add({ targets: rays, alpha: 0.5, duration: 300 });
      scene.tweens.add({ targets: glow, alpha: 0.55, duration: 300 });
      scene.tweens.add({ targets: chest, angle: { from: -3, to: 3 }, duration: 45, yoyo: true, repeat: Math.round(6 * k), onComplete: () => chest.setAngle(0) });
    });
    // ---- 4) estallido
    const burstAt = ajarAt + Math.round(620 * k);
    later(burstAt, () => burst());

    function burst() {
      if (phase !== 'intro' || finished) return;
      phase = 'reveal';
      timers.forEach((tm) => tm.remove(false));
      timers.length = 0;
      scene.tweens.killTweensOf(chest);
      hint.destroy();
      chest.setAngle(0).setAlpha(1).setTexture(key('open'));
      chest.y = cy;
      fit(chest, 320);
      const s2 = chest.scale;
      chest.setScale(s2 * 1.3);
      scene.tweens.add({ targets: chest, scale: s2, duration: 420, ease: 'Back.easeOut' });
      const flash = scene.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, st.rainbow ? 0xffffff : st.glow, st.flash);
      root.add(flash);
      scene.tweens.add({ targets: flash, alpha: 0, duration: 380 + st.flash * 300, onComplete: () => flash.destroy() });
      rays.setAlpha(1);
      glow.setAlpha(0.7);
      beam.setAlpha(st.beam ? 0.85 : 0.5).setScale(1.2, 1.1);
      scene.tweens.add({ targets: beam, alpha: st.beam ? 0.45 : 0.2, duration: 900 });
      if (st.camera) scene.cameras.main.shake(260 + st.camera * 20000, st.camera);
      AudioManager.play(`chest_open_${T}`);
      burstParticles(cx, cy - 50, st.sparks);
      burstParticles(cx, cy - 50, Math.round(st.sparks / 2), { tex: 'particle_star', scale: 0.8 });
      if (st.coins) {
        for (let i = 0; i < st.coins; i++) {
          const c = fit(scene.add.image(cx, cy - 40, 'icon_coin'), 42);
          root.add(c);
          const ang = Phaser.Math.FloatBetween(-Math.PI * 0.95, -Math.PI * 0.05);
          const dist = Phaser.Math.Between(170, 360);
          scene.tweens.add({ targets: c, x: cx + Math.cos(ang) * dist, y: cy - 40 + Math.sin(ang) * dist, angle: Phaser.Math.Between(-200, 200), duration: 520, ease: 'Cubic.easeOut', onComplete: () => scene.tweens.add({ targets: c, y: c.y + 500, alpha: 0, duration: 600, delay: i * 25, ease: 'Cubic.easeIn', onComplete: () => c.destroy() }) });
        }
      }
      if (st.confetti) extras.push(Celebration.confetti(scene, cx, cy - 60, { n: 90, depth: depth + 1 }));
      if (st.beam) {
        // lluvia continua mientras se reparten los premios (épico: runas que suben · legendario: cristales arcoíris)
        later(900, () => {
          if (finished) return;
          const e = scene.add.particles(cx, 570, st.particle, {
            x: { min: -90, max: 90 },
            speedY: { min: -260, max: -120 },
            speedX: { min: -50, max: 50 },
            lifespan: 1500,
            scale: { start: 0.7, end: 0 },
            alpha: { start: 1, end: 0 },
            tint: st.tints,
            frequency: T === 'legend' ? 70 : 120,
            blendMode: 'ADD',
          });
          e.setDepth(depth + 1).setScrollFactor(0);
          extras.push(e);
        });
      }
      // el cofre baja para dejar sitio a los premios
      scene.tweens.add({ targets: [chest, glow, rays], y: 610, duration: 480, delay: 380, ease: 'Sine.easeInOut' });
      scene.tweens.add({ targets: beam, y: 590, duration: 480, delay: 380, ease: 'Sine.easeInOut' });
      scene.tweens.add({ targets: chest, scale: s2 * 0.8, duration: 480, delay: 420, ease: 'Sine.easeInOut' });
      revealTimer = scene.time.delayedCall(many ? 700 : 820, revealNext);
    }

    // ---- 5) recompensas una a una
    function slots() {
      const n = list.length;
      const cols = n <= 7 ? Math.max(1, n) : n <= 16 ? 8 : n <= 30 ? 10 : 12;
      const rows = Math.ceil(n / cols);
      const scale = Math.min(1, 1500 / (cols * (CARD_W + 16)), (rows > 1 ? 560 : 230) / (rows * (CARD_H + 16)));
      const y0 = rows > 1 ? 160 + ((CARD_H + 16) * scale) / 2 : 300;
      return list.map((_, i) => {
        const row = Math.floor(i / cols);
        const inRow = row === rows - 1 ? n - row * cols : cols;
        const col = i % cols;
        return { x: cx + (col - (inRow - 1) / 2) * (CARD_W + 16) * scale, y: y0 + row * (CARD_H + 16) * scale, scale, rows };
      });
    }
    const slotList = slots();
    const manyRows = slotList.length && slotList[0].rows > 1;

    function settle(card, slot, quick) {
      scene.tweens.killTweensOf(card);
      scene.tweens.add({ targets: card, x: slot.x, y: slot.y, scale: slot.scale, alpha: 1, angle: 0, duration: quick ? 160 : 320, ease: 'Cubic.easeOut' });
      if (card.halo && card.halo.active) {
        const h = card.halo;
        card.halo = null;
        scene.tweens.add({ targets: h, alpha: 0, duration: 200, onComplete: () => h.destroy() });
      }
    }

    function revealNext() {
      if (finished) return;
      if (flying) {
        settle(flying.card, flying.slot, true);
        flying = null;
      }
      if (revealIdx >= list.length) return finish();
      const i = revealIdx++;
      const r = list[i];
      const slot = slotList[i];
      const card = rewardCard(scene, r);
      card.setPosition(cx, 600).setScale(0.15).setAlpha(0);
      cardLayer.add(card);
      cards.push(card);
      const look = card.look;
      const fancy = r.type === 'cosmetic' || r.type === 'skin';
      const order = fancy ? (RARITIES[r.rarity] || RARITIES.rare).order : -1;
      // en el resumen de «abrir todos» las fichas van directas a su sitio (rápido); solo se paran las épicas y legendarias
      const spotlight = !many || order >= 2;
      AudioManager.play(revealSound(r), { intensity: 0.8 });
      if (r.pity) AudioManager.play('chest_pity');
      if (!spotlight) {
        scene.tweens.add({ targets: card, x: slot.x, y: slot.y, scale: slot.scale, alpha: 1, duration: 260, ease: 'Back.easeOut' });
        revealTimer = scene.time.delayedCall(fancy ? 200 : 140, revealNext);
        return;
      }
      // presentación en grande con halo del color de la rareza
      const sy = 330;
      const big = fancy ? 1.5 : 1.25;
      if (fancy) {
        const halo = fit(scene.add.image(cx, sy, 'fx_chest_glow'), 620).setTint(look.glow).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD);
        cardLayer.addAt(halo, 0);
        card.halo = halo;
        scene.tweens.add({ targets: halo, alpha: 0.5 + order * 0.12, duration: 240 });
        scene.tweens.add({ targets: halo, angle: 90, duration: 2400 });
      }
      cardLayer.bringToTop(card);
      scene.tweens.add({ targets: card, x: cx, y: sy, scale: big, alpha: 1, duration: 340, ease: 'Back.easeOut' });
      if (fancy) {
        later(240, () => {
          if (finished) return;
          burstParticles(cx, sy, 10 + order * 10, { tex: 'fx_chest_spark', tints: [look.color, look.glow, 0xffffff], scale: 0.7, extra: { angle: { min: 0, max: 360 }, speed: { min: 160, max: 420 + order * 80 }, gravityY: 120, lifespan: 800 } });
          if (order >= 3) {
            extras.push(Celebration.confetti(scene, cx, sy + 40, { n: 70, depth: depth + 1 }));
            scene.cameras.main.shake(200, 0.006);
          }
        });
        scene.tweens.add({ targets: card, angle: { from: -4, to: 4 }, duration: 110, yoyo: true, repeat: 1, delay: 340, onComplete: () => card.active && card.setAngle(0) });
      }
      flying = { card, slot };
      const hold = fancy ? 1150 + order * 250 : 620;
      revealTimer = scene.time.delayedCall(hold, () => {
        if (flying && flying.card === card) {
          settle(card, slot, false);
          flying = null;
        }
        revealTimer = scene.time.delayedCall(260, revealNext);
      });
    }

    // ---- 6) final: botones
    function finish() {
      if (phase === 'done' || finished) return;
      phase = 'done';
      if (manyRows) {
        // resumen grande: el cofre se aparta
        scene.tweens.add({ targets: [chest, glow, rays, beam], alpha: 0, duration: 300 });
        extras.forEach((e) => e && e.active && e.stop && e.stop());
      }
      const defs = [...actions.map((a) => ({ ...a, extra: true })), { text: doneText, color: 'ok', width: 300, onClick: () => close() }];
      const gap = 24;
      const total = defs.reduce((n, d) => n + (d.width || 340), 0) + gap * (defs.length - 1);
      let x = cx - total / 2;
      defs.forEach((d, i) => {
        const w = d.width || 340;
        const btn = new Button(scene, x + w / 2, GAME_H - 66, {
          text: d.text,
          icon: d.icon,
          width: w,
          height: 84,
          color: d.color || 'gold',
          fontSize: d.fontSize || 32,
          onClick: () => {
            if (finished) return;
            if (d.extra) close(d.onClick);
            else d.onClick();
          },
        });
        // los botones van fuera del contenedor (a nivel de escena) para que su zona táctil sea fiable
        btn.setDepth(depth + 3).setScrollFactor(0).setScale(0);
        scene.tweens.add({ targets: btn, scale: 1, duration: 280, delay: i * 70, ease: 'Back.easeOut' });
        buttons.push(btn);
        x += w + gap;
      });
    }

    /** Toque en la pantalla: adelanta el paso actual */
    function advance() {
      if (finished) return;
      if (phase === 'intro') return burst();
      if (phase === 'reveal' && revealIdx > 0) {
        if (revealTimer) revealTimer.remove(false);
        revealNext();
      }
    }

    function close(after) {
      if (finished) return;
      finished = true;
      scene.__modals = Math.max(0, (scene.__modals || 1) - 1);
      timers.forEach((tm) => tm.remove(false));
      if (revealTimer) revealTimer.remove(false);
      raySpin.stop();
      glowPulse.stop();
      // los botones se quitan ya (su propio «hover» mata los tweens que los tengan como objetivo: no pueden ir en el fundido)
      buttons.forEach((b) => {
        b.disableInteractive();
        scene.tweens.killTweensOf(b);
        b.setVisible(false);
      });
      extras.forEach((e) => e && e.active && e.destroy());
      scene.tweens.add({
        targets: root,
        alpha: 0,
        duration: 220,
        onComplete: () => {
          buttons.forEach((b) => b.destroy());
          scene.tweens.killTweensOf([chest, glow, rays, beam, ...cards]);
          root.destroy();
          if (after) after();
          else if (onDone) onDone();
        },
      });
    }

    // si la escena se cierra con la secuencia abierta, no deja nada colgando
    const onShutdown = () => {
      if (finished) return;
      finished = true;
      timers.forEach((tm) => tm.remove(false));
      if (revealTimer) revealTimer.remove(false);
    };
    scene.events.once('shutdown', onShutdown);
    root.once('destroy', () => scene.events.off('shutdown', onShutdown));

    return { root, close, advance, state: () => phase, cards: () => cards, buttons: () => buttons, list, tier: T };
  },
};

export default ChestOpening;
export { ChestOpening };
