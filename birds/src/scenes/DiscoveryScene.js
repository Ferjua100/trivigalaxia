// PANTALLA ESPECIAL DE DESCUBRIMIENTO (3.0). Dueño: agente "secrets". Contrato: docs/V3_SPEC.md §3.4.
//
// Datos de entrada (scene.start('Discovery', data)):
//   { secretId | secretIds:[…], next:{scene, data} }   revela uno o varios niveles secretos, uno tras otro
//        (COLA). Cada uno se enseña UNA sola vez (save.secretLevels.seen). Animación: temblor en la
//        oscuridad → la entrada se abre con un destello → el escenario EXCLUSIVO del nivel aparece por un
//        iris → sello del tipo, nombre, descripción, premios y las 3 estrellas por ganar.
//        Botones: «¡Jugar!» (Game {secretId}) y «Más tarde» / «Siguiente» (si hay más en la cola).
//   { list: true, worldId }                             niveles secretos DESCUBIERTOS de un mundo (los que
//        siguen ocultos no se enumeran ni se nombran).
//   { kind:'info', title, text, icon, bg, color, next } descubrimiento genérico (encuentros, artefacto…).
// `next` = adónde ir al cerrar (por defecto LevelSelect del mundo del secreto, o el Mapa).
// QA: scene.current (id en pantalla), scene.queue (pendientes), scene.ready (animación terminada),
//     scene.play() / scene.later().

import AssetLoader from '../core/AssetLoader.js';
import { backgroundOf } from '../data/scenery.js';
import { GAME_W, GAME_H, FONTS } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import SecretLevels from '../progression/SecretLevels.js';
import { secretDef } from '../data/levels/secret/index.js';
import { getWorld } from '../data/worlds.js';
import Theme from '../ui/Theme.js';
import Panel from '../ui/Panel.js';
import Button from '../ui/Button.js';
import Transitions from '../ui/Transitions.js';
import TopBar, { fitImage } from '../ui/TopBar.js';

const CX = GAME_W / 2;
const ICON_Y = 262;

export default class DiscoveryScene extends Phaser.Scene {
  constructor() {
    super('Discovery');
  }

  init(data = {}) {
    this.d = data || {};
    const ids = Array.isArray(this.d.secretIds) ? this.d.secretIds.slice() : this.d.secretId ? [this.d.secretId] : [];
    this.queue = [...new Set(ids)].filter((id) => secretDef(id));
    this.total = this.queue.length;
    this.shown = 0;
    this.next = this.d.next || null;
    this.worldId = Number(this.d.worldId) || null;
    this.current = null;
    this.ready = false;
    this.maskGfx = null;
  }

  /** INTEGRACIÓN 3.0 (carga perezosa): los escenarios exclusivos de los secretos que se van a revelar */
  preload() {
    const keys = this.queue.map((id) => backgroundOf(secretDef(id), null));
    if (this.d && this.d.kind === 'info' && this.d.bg) keys.push(this.d.bg);
    AssetLoader.queue(this, keys.slice(0, 4));
  }

  create() {
    this.events.once('shutdown', () => this.cleanup());
    if (this.d.list) this.showList();
    else if (this.queue.length) this.showSecret(this.queue.shift());
    else if (this.d.kind === 'info' || this.d.title) this.showInfo();
    else return this.leave();
    Transitions.enter(this);
  }

  cleanup() {
    if (this.maskGfx) this.maskGfx.destroy();
    this.maskGfx = null;
  }

  tex(key) {
    return PlaceholderFactory.ensure(this, key);
  }

  backdrop(key) {
    const k = this.tex(key && this.textures.exists(key) ? key : key || 'bg_world1');
    const bg = this.add.image(CX, GAME_H / 2, k);
    bg.setScale(Math.max(GAME_W / bg.width, GAME_H / bg.height) * 1.04);
    this.add.rectangle(CX, GAME_H / 2, GAME_W, GAME_H, 0x0b1630, 0.5);
    return bg;
  }

  /** Rayos giratorios detrás del icono */
  rays(x, y, color = 0xfff59d, alpha = 0.26) {
    const g = this.add.graphics({ x, y });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.fillStyle(i % 2 ? 0xffffff : color, i % 2 ? alpha * 0.55 : alpha).slice(0, 0, 420, a, a + 0.18, false).fillPath();
    }
    this.tweens.add({ targets: g, angle: 360, duration: 16000, repeat: -1 });
    return g;
  }

  // ---------------------------------------------------------------------------
  // Revelación de un nivel secreto
  // ---------------------------------------------------------------------------
  showSecret(id) {
    const lv = secretDef(id);
    this.current = id;
    this.ready = false;
    this.shown++;
    this.worldId = Number(lv.world);
    SecretLevels.markSeen(id); // una sola vez por secreto
    this.tweens.killAll();
    this.time.removeAllEvents();
    this.cleanup();
    this.children.removeAll(true);
    const info = SecretLevels.typeInfo(lv);
    const world = getWorld(this.worldId);

    // --- 1) oscuridad y escenario exclusivo tapado por un iris cerrado
    this.add.rectangle(CX, GAME_H / 2, GAME_W, GAME_H, 0x0a0618, 1);
    const lvBg = backgroundOf(lv, null); // INTEGRACIÓN 3.0: también el fondo de un `scenery` con preset
    const bgKey = this.tex(lvBg && this.textures.exists(lvBg) ? lvBg : (world && world.bg) || 'bg_world1');
    const bg = this.add.image(CX, GAME_H / 2, bgKey);
    const cover = Math.max(GAME_W / bg.width, GAME_H / bg.height);
    bg.setScale(cover * 1.16);
    const veil = this.add.rectangle(CX, GAME_H / 2, GAME_W, GAME_H, 0x12082e, 0.34);
    const rays = this.rays(CX, ICON_Y, info.color).setAlpha(0);
    const iris = { r: 0 };
    const mg = this.make.graphics({ x: 0, y: 0, add: false });
    this.maskGfx = mg;
    const drawIris = () => mg.clear().fillStyle(0xffffff, 1).fillCircle(CX, ICON_Y, Math.max(0.01, iris.r));
    drawIris();
    const mask = mg.createGeometryMask();
    for (const o of [bg, veil, rays]) o.setMask(mask);

    // --- 2) la entrada tiembla en la oscuridad
    const glow = this.add.image(CX, ICON_Y, this.tex('fx_sec_glow')).setTint(info.color).setBlendMode('ADD').setScale(0.2).setAlpha(0);
    const door = fitImage(this.add.image(CX, ICON_Y, this.tex('icon_secret_level')), 190);
    const doorScale = door.scale;
    door.setScale(doorScale * 0.2).setAlpha(0);
    this.tweens.add({ targets: door, scale: doorScale, alpha: 1, duration: 520, ease: 'Back.easeOut' });
    this.tweens.add({ targets: glow, scale: 2.1, alpha: 0.75, duration: 900, ease: 'Sine.easeOut' });
    this.tweens.add({ targets: door, x: { from: CX - 7, to: CX + 7 }, duration: 55, yoyo: true, repeat: 7, delay: 420, onComplete: () => door.setX(CX) });
    AudioManager.play('sec_rumble');
    this.time.delayedCall(430, () => this.cameras.main.shake(520, 0.006));
    // chispas que caen hacia la entrada
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + Math.random() * 0.4;
      const dist = 300 + Math.random() * 160;
      const st = this.add.image(CX + Math.cos(a) * dist, ICON_Y + Math.sin(a) * dist, 'particle_star').setTint(i % 2 ? 0xfff59d : info.color).setScale(0.5).setAlpha(0);
      this.tweens.add({ targets: st, x: CX, y: ICON_Y, alpha: { from: 0.95, to: 0 }, scale: 0.15, angle: 240, duration: 620, delay: 180 + i * 38, ease: 'Cubic.easeIn', onComplete: () => st.destroy() });
    }

    // --- 3) se abre: destello + iris + escenario
    this.time.delayedCall(1050, () => {
      AudioManager.play('sec_open');
      const flash = this.add.rectangle(CX, GAME_H / 2, GAME_W, GAME_H, 0xffffff, 0.9).setDepth(50);
      this.tweens.add({ targets: flash, alpha: 0, duration: 520, ease: 'Quad.easeOut', onComplete: () => flash.destroy() });
      this.tweens.add({ targets: iris, r: 1150, duration: 900, ease: 'Cubic.easeOut', onUpdate: drawIris, onComplete: () => [bg, veil, rays].forEach((o) => o.clearMask()) });
      this.tweens.add({ targets: bg, scale: cover * 1.03, duration: 3200, ease: 'Sine.easeOut' });
      this.tweens.add({ targets: rays, alpha: 1, duration: 500 });
      this.tweens.add({ targets: door, scale: doorScale * 2.4, alpha: 0, duration: 420, ease: 'Quad.easeIn', onComplete: () => door.destroy() });
      this.tweens.add({ targets: glow, scale: 3.2, alpha: 0.4, duration: 700 });
      const burst = this.add.particles(CX, ICON_Y, 'particle_star', { speed: { min: 220, max: 620 }, lifespan: 900, scale: { start: 0.7, end: 0 }, rotate: { start: 0, end: 300 }, tint: [0xfff59d, info.color, 0xffffff], emitting: false }).setDepth(40);
      burst.explode(34);
      this.time.delayedCall(1200, () => burst.destroy());
    });

    // --- 4) sello del tipo, título, ficha y botones
    this.time.delayedCall(1500, () => this.buildCard(id, lv, info, world));
  }

  buildCard(id, lv, info, world) {
    // icono del tipo, sellado
    const icon = fitImage(this.add.image(CX, ICON_Y, this.tex(info.icon)), 230);
    const target = icon.scale;
    icon.setScale(target * 2.6).setAlpha(0).setAngle(-18);
    this.tweens.add({
      targets: icon,
      scale: target,
      alpha: 1,
      angle: 0,
      duration: 300,
      ease: 'Back.easeOut',
      onComplete: () => {
        AudioManager.play('sec_stamp');
        this.cameras.main.shake(110, 0.005);
        this.tweens.add({ targets: icon, y: ICON_Y - 12, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      },
    });
    // estrellitas flotando sobre el escenario
    const amb = this.add.particles(0, 0, 'particle_star', { x: { min: 0, max: GAME_W }, y: { min: 130, max: 470 }, lifespan: 2600, speedY: { min: -30, max: -8 }, scale: { start: 0.34, end: 0 }, alpha: { start: 0.9, end: 0 }, tint: [0xfff59d, 0xffffff, info.color], frequency: 190, blendMode: 'ADD' });
    amb.setDepth(2);

    const head = Theme.text(this, CX, 44, '¡NIVEL SECRETO DESCUBIERTO!', { size: 62, style: 'heading', color: '#FFF59D', stroke: '#4A148C', strokeThickness: 12 }).setAlpha(0).setDepth(5);
    this.tweens.add({ targets: head, alpha: 1, y: 72, duration: 420, ease: 'Back.easeOut' });
    this.tweens.add({ targets: head, scale: 1.04, duration: 900, yoyo: true, repeat: -1, delay: 500, ease: 'Sine.easeInOut' });
    if (this.total > 1) Theme.text(this, GAME_W - 110, 44, `${this.shown} de ${this.total}`, { size: 30, style: 'heading', color: '#FFFFFF', stroke: '#4A148C', strokeThickness: 8 }).setDepth(5);

    const panel = new Panel(this, CX, 652, 1040, 396, {});
    panel.setDepth(4);
    // chapa del tipo
    const chipW = 380;
    const chip = this.add.graphics();
    chip.fillStyle(0x3b2414, 1).fillRoundedRect(-chipW / 2 - 4, -224, chipW + 8, 58, 29);
    chip.fillStyle(info.color, 1).fillRoundedRect(-chipW / 2, -220, chipW, 50, 25);
    chip.fillStyle(0xffffff, 0.25).fillRoundedRect(-chipW / 2 + 14, -216, chipW - 28, 10, 5);
    panel.add(chip);
    panel.add(Theme.text(this, 0, -196, info.name, { size: 30, style: 'heading', color: '#FFFFFF', stroke: '#3B2414', strokeThickness: 6 }));
    const name = Theme.text(this, 0, -128, lv.name, { size: 58, style: 'heading', color: '#5D3A1A' });
    if (name.width > 940) name.setScale(940 / name.width);
    panel.add(name);
    panel.add(Theme.text(this, 0, -62, lv.description || '', { size: 27, color: '#5D3A1A', wrap: 900 }));
    panel.add(Theme.text(this, -250, 6, world ? `Mundo ${world.id} · ${world.name}` : '', { size: 23, color: '#8A5A2B' }));
    // tres estrellas por ganar
    panel.add(Theme.text(this, 196, 6, 'Estrellas por ganar:', { size: 23, color: '#8A5A2B' }));
    for (let k = 0; k < 3; k++) panel.add(fitImage(this.add.image(334 + k * 50, 4, 'icon_star_empty'), 44));
    // premios de la primera vez
    const items = SecretLevels.rewardItems(lv);
    if (items.length) {
      panel.add(Theme.text(this, -430, 56, 'Premios:', { size: 24, style: 'heading', color: '#7E57C2' }));
      let x = -340;
      for (const it of items.slice(0, 5)) {
        const im = fitImage(this.add.image(x, 56, this.tex(it.icon)), 42);
        panel.add(im);
        const t = this.add.text(x + 28, 56, it.text || it.label, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '24px', color: '#5D3A1A' }).setOrigin(0, 0.5);
        panel.add(t);
        x += 28 + t.width + 44;
      }
    }
    const more = this.queue.length;
    panel.add(new Button(this, -240, 140, { text: more ? 'Siguiente' : 'Más tarde', width: 390, height: 92, color: 'blue', drawIcon: more ? 'next' : null, fontSize: 36, onClick: () => this.later() }));
    const play = new Button(this, 240, 140, { text: '¡Jugar!', width: 390, height: 92, color: 'ok', drawIcon: 'play', fontSize: 38, onClick: () => this.play() });
    panel.add(play);
    this.tweens.add({ targets: play, scale: 1.06, duration: 600, yoyo: true, repeat: -1, delay: 900, ease: 'Sine.easeInOut' });
    panel.setScale(0.6).setAlpha(0);
    panel.y += 70;
    this.tweens.add({
      targets: panel,
      scale: 1,
      alpha: 1,
      y: 652,
      duration: 420,
      delay: 260,
      ease: 'Back.easeOut',
      onStart: () => AudioManager.play('sec_reveal'),
      onComplete: () => {
        this.ready = true;
      },
    });
  }

  /** «¡Jugar!»: entra en el nivel recién descubierto (lo demás de la cola ya queda descubierto y sin ver) */
  play() {
    if (!this.current) return;
    Transitions.go(this, 'Game', { secretId: this.current });
  }

  /** «Más tarde» / «Siguiente» */
  later() {
    if (this.queue.length) {
      AudioManager.play('sec_whoosh');
      return this.showSecret(this.queue.shift());
    }
    this.leave();
  }

  // ---------------------------------------------------------------------------
  // Descubrimiento genérico
  // ---------------------------------------------------------------------------
  showInfo() {
    const d = this.d;
    this.backdrop(d.bg || 'bg_world1');
    this.rays(CX, 300, d.color ?? 0xfff59d);
    if (d.icon) fitImage(this.add.image(CX, 300, this.tex(d.icon)), 240);
    AudioManager.play('v3_discover');
    Theme.text(this, CX, 100, d.title || '¡Nuevo descubrimiento!', { size: 62, style: 'heading', color: '#FFF59D', stroke: '#4A148C', strokeThickness: 12 });
    const panel = new Panel(this, CX, 650, 940, 280, {});
    panel.add(Theme.text(this, 0, -50, d.text || '', { size: 32, color: '#5D3A1A', wrap: 840 }));
    panel.add(new Button(this, 0, 80, { text: 'Continuar', width: 380, height: 92, color: 'ok', fontSize: 38, onClick: () => this.leave() }));
    this.ready = true;
  }

  // ---------------------------------------------------------------------------
  // Lista de secretos descubiertos de un mundo
  // ---------------------------------------------------------------------------
  showList() {
    const w = getWorld(this.worldId) || getWorld(1);
    this.worldId = w.id;
    this.backdrop(w.bg);
    new TopBar(this, { title: 'Niveles secretos', back: () => this.leave() });
    Theme.text(this, CX, 150, `Mundo ${w.id} · ${w.name}`, { size: 30, style: 'heading', color: '#FFFFFF', stroke: '#1b2a49', strokeThickness: 7 });
    const all = SecretLevels.list(w.id);
    const list = all.filter((s) => SecretLevels.isPlayable(s.id));
    this.ready = true;
    if (!list.length) {
      fitImage(this.add.image(CX, 400, this.tex('icon_sec_mystery')), 200);
      Theme.text(this, CX, 560, 'Todavía no has descubierto ningún nivel secreto aquí.\n¡Explora cada rincón de los niveles!', { size: 34, color: '#FFFFFF', stroke: '#1b2a49', strokeThickness: 7 });
      return;
    }
    const n = Math.min(list.length, 5);
    const gap = 28;
    const cw = Math.min(440, Math.floor((GAME_W - 120 - (n - 1) * gap) / n));
    const total = n * cw + (n - 1) * gap;
    list.slice(0, n).forEach((s, i) => {
      const x = CX - total / 2 + cw / 2 + i * (cw + gap);
      const panel = new Panel(this, x, 500, cw, 500, {});
      const lv = s.level;
      const info = SecretLevels.typeInfo(lv);
      panel.add(fitImage(this.add.image(0, -150, this.tex(info.icon)), Math.min(150, cw * 0.5)));
      const nm = Theme.text(this, 0, -44, lv.name, { size: cw < 330 ? 26 : 32, style: 'heading', color: '#5D3A1A', wrap: cw - 40 });
      panel.add(nm);
      panel.add(Theme.text(this, 0, 22, info.name, { size: 22, color: '#7E57C2' }));
      for (let k = 0; k < 3; k++) panel.add(fitImage(this.add.image((k - 1) * 58, 76, k < s.stars ? 'icon_star' : 'icon_star_empty'), 50));
      panel.add(new Button(this, 0, 176, { text: 'Jugar', width: Math.min(300, cw - 40), height: 84, color: 'ok', drawIcon: 'play', fontSize: 34, onClick: () => Transitions.go(this, 'Game', { secretId: s.id }) }));
    });
    const left = all.length - all.filter((s) => s.discovered).length;
    Theme.text(this, CX, 806, left > 0 ? '¿Habrá más? Sigue explorando…' : '¡Has descubierto todos los niveles secretos de este mundo!', { size: 30, style: 'heading', color: '#FFF59D', stroke: '#1b2a49', strokeThickness: 7 });
  }

  leave() {
    const n = this.next;
    if (n && n.scene) return Transitions.go(this, n.scene, n.data || {});
    if (this.worldId) return Transitions.go(this, 'LevelSelect', { worldId: this.worldId });
    Transitions.go(this, 'WorldMap', {});
  }
}
