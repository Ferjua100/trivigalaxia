// MAPA DEL ENDGAME ('EndgameHub') — agente `endgame-hub` (docs/V4_SPEC.md §3, §10).
// Las cuatro islas flotantes de bg_endgame_hub son los mundos 9-12 de la segunda campaña:
//   · cada isla enseña su estado (cerrada con niebla y candado / disponible / completada), estrellas y porcentaje;
//   · tocar una isla abierta abre su FICHA: jefe final, progreso, «¡Jugar!» (LevelSelect del mundo: niveles normales,
//     especiales, desafío y jefe) y «Ascendido» (LevelSelect {ascended: true}) cuando el mundo está completado;
//   · un pájaro (el avatar del perfil) espera sobre la isla en la que toca jugar;
//   · la barra inferior lleva a las Guaridas de los jefes (ventana con los seis; variante legendaria tras la primera
//     victoria), la Torre del Caos, la Supervivencia, los Desafíos legendarios y los Rangos (Perfil → Rangos);
//   · arriba a la derecha, la Colección del Multiverso (una reliquia por mundo; premio al completar los cuatro).
// Sin endgame: pantalla cerrada SIN spoilers (no se ven las islas ni se nombran los mundos).
// Primera entrada tras un desbloqueo real: cinemática del portal ('EndgameCinema' {kind: 'unlock'}).
// init: {worldId?} isla a destacar · {lair?} abre la ventana de guaridas · {open: 'lairs' | 'collection' | 'world'}.
// QA: scene.hubState(), scene.tapIsland(id), scene.openWorld(id), scene.openLairs(), scene.openCollection(), scene.dock.
import { GAME_W, GAME_H, COLORS, DEPTHS } from '../config/constants.js';
import SaveManager from '../core/SaveManager.js';
import AudioManager from '../core/AudioManager.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import Endgame from '../progression/Endgame.js';
import Tower from '../progression/Tower.js';
import Survival from '../progression/Survival.js';
import Ranks from '../progression/Ranks.js';
import Legendary from '../progression/Legendary.js';
import Profile from '../progression/Profile.js';
import { getEndgameBoss } from '../data/endgameBosses.js';
import { getBird } from '../data/birds.js';
import TopBar from '../ui/TopBar.js';
import Button from '../ui/Button.js';
import Theme from '../ui/Theme.js';
import Toast from '../ui/Toast.js';
import Modal from '../ui/Modal.js';
import Transitions from '../ui/Transitions.js';
import { lazyBg, sceneBg, fit, fmtTime } from '../ui/V4Kit.js';

/** Centro de cada isla sobre el fondo (coordenadas de juego 1600×900), placa de estado y partículas de ambiente */
export const HUB_ISLANDS = {
  9: { x: 225, y: 470, r: 170, plate: { x: 225, y: 676 }, glow: 0x8f7bff, fx: 'fx4_crystal', fxTint: 0xffffff },
  10: { x: 636, y: 468, r: 170, plate: { x: 636, y: 690 }, glow: 0xff8a3d, fx: 'particle_star', fxTint: 0xff9a3d },
  11: { x: 1010, y: 362, r: 165, plate: { x: 1010, y: 596 }, glow: 0xff7ad9, fx: 'fx4_bubble', fxTint: 0xffffff },
  12: { x: 1404, y: 440, r: 165, plate: { x: 1404, y: 664 }, glow: 0x9fe3ff, fx: 'fx4_star', fxTint: 0xffffff },
};
const PURPLE = 0x6a3fd1;
const D = { fog: 2, fx: 3, plate: 6, marker: 8, dock: DEPTHS.hud };

export default class EndgameHubScene extends Phaser.Scene {
  constructor() {
    super('EndgameHub');
  }

  init(data = {}) {
    this.focus = Number(data.worldId || 0);
    this.openOnStart = data.open || (data.lair ? 'lairs' : null);
    this.islands = {};
    this.dock = [];
    this.modal = null;
  }

  preload() {
    lazyBg(this, 'bg_endgame_hub');
  }

  create() {
    if (!Endgame.isUnlocked()) return this.createLocked();
    if (Endgame.introPending()) {
      // desbloqueo real y todavía sin presentar: primero, el portal
      this.time.delayedCall(10, () => this.scene.start('EndgameCinema', { kind: 'unlock' }));
      return undefined;
    }
    Endgame.markIntroSeen();
    for (const k of ['icon_lock4', 'mode_tower', 'mode_survival', 'mode_legendary', 'mode_ascended', 'icon_laurel', 'icon_trophy4', 'fx4_crystal', 'fx4_bubble', 'fx4_star', 'fx4_cosmic', 'particle_star', 'icon_star', 'icon_star_empty']) PlaceholderFactory.ensure(this, k);

    const bg = sceneBg(this, 'bg_endgame_hub', { dim: 0 });
    this.bg = bg;
    // viñetas para que se lean la barra superior y la inferior
    const g = this.add.graphics();
    g.fillGradientStyle(0x0b1030, 0x0b1030, 0x0b1030, 0x0b1030, 0.7, 0.7, 0, 0).fillRect(0, 0, GAME_W, 210);
    g.fillGradientStyle(0x0b1030, 0x0b1030, 0x0b1030, 0x0b1030, 0, 0, 0.8, 0.8).fillRect(0, GAME_H - 230, GAME_W, 230);
    this.makeSky();

    this.worlds = Endgame.worlds();
    this.current = this.pickCurrent();
    this.makePaths();
    this.worlds.forEach((w, i) => this.makeIsland(w, i));
    this.makeMarker();
    this.makeDock();
    this.makeHeader();

    new TopBar(this, { title: 'Endgame', back: 'Menu', coins: SaveManager.get().player.coins, ribbonColor: PURPLE });
    Transitions.enter(this);
    AudioManager.playMusic('endgame_hub');

    if (this.openOnStart === 'lairs') this.time.delayedCall(500, () => this.openLairs());
    else if (this.openOnStart === 'collection') this.time.delayedCall(500, () => this.openCollection());
    else if (this.openOnStart === 'world' && this.focus) this.time.delayedCall(500, () => this.openWorld(this.focus));
    return undefined;
  }

  // ---------------------------------------------------------------------------
  // Endgame cerrado: sin spoilers
  // ---------------------------------------------------------------------------
  createLocked() {
    const g = this.add.graphics();
    g.fillGradientStyle(0x0a0f2c, 0x0a0f2c, 0x241a4d, 0x241a4d, 1).fillRect(0, 0, GAME_W, GAME_H);
    PlaceholderFactory.ensure(this, 'particle_star');
    PlaceholderFactory.ensure(this, 'icon_lock4');
    PlaceholderFactory.ensure(this, 'obj_portal_magenta');
    for (let i = 0; i < 60; i++) {
      const s = this.add.image(Phaser.Math.Between(20, GAME_W - 20), Phaser.Math.Between(120, GAME_H - 20), 'particle_star').setAlpha(Phaser.Math.FloatBetween(0.2, 0.8));
      s.setScale(Phaser.Math.FloatBetween(0.12, 0.34));
      this.tweens.add({ targets: s, alpha: 0.1, duration: Phaser.Math.Between(900, 2400), yoyo: true, repeat: -1, delay: Phaser.Math.Between(0, 2000) });
    }
    // un portal dormido (silueta oscura) con su candado
    const portal = fit(this.add.image(GAME_W / 2, 400, 'obj_portal_magenta'), 380).setTint(0x2a2350);
    this.tweens.add({ targets: portal, scale: portal.scale * 1.04, duration: 2200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const lock = fit(this.add.image(GAME_W / 2, 410, 'icon_lock4'), 150);
    this.tweens.add({ targets: lock, angle: { from: -5, to: 5 }, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    Theme.text(this, GAME_W / 2, 660, 'Un portal legendario duerme aquí…', { size: 46, style: 'heading', color: '#FFFFFF', stroke: '#1b1440', strokeThickness: 8 });
    Theme.text(this, GAME_W / 2, 736, 'Vence al jefe final de la Galaxia Multiplicadora (mundo 8) para despertarlo.', { size: 30, color: '#D9D2FF', stroke: '#1b1440', strokeThickness: 6, wrap: 1200 });
    new Button(this, GAME_W / 2, 822, { text: 'Ir al mapa', width: 320, height: 84, color: 'ok', drawIcon: 'map', fontSize: 34, onClick: () => Transitions.go(this, 'WorldMap', {}) });
    new TopBar(this, { title: 'Endgame', back: 'Menu', coins: SaveManager.get().player.coins, ribbonColor: PURPLE });
    this.locked = true;
    Transitions.enter(this);
    AudioManager.playMusic('menu');
    return undefined;
  }

  // ---------------------------------------------------------------------------
  // Cielo: estrellas que parpadean y alguna estrella fugaz
  // ---------------------------------------------------------------------------
  makeSky() {
    for (let i = 0; i < 26; i++) {
      const s = this.add.image(Phaser.Math.Between(20, GAME_W - 20), Phaser.Math.Between(110, GAME_H - 240), 'particle_star').setBlendMode('ADD').setAlpha(0.15);
      s.setScale(Phaser.Math.FloatBetween(0.1, 0.3));
      this.tweens.add({ targets: s, alpha: { from: 0.1, to: 0.85 }, duration: Phaser.Math.Between(900, 2600), yoyo: true, repeat: -1, delay: Phaser.Math.Between(0, 2500), ease: 'Sine.easeInOut' });
    }
    const shoot = () => {
      if (!this.sys.isActive()) return;
      const x = Phaser.Math.Between(200, GAME_W - 100);
      const y = Phaser.Math.Between(110, 260);
      const st = this.add.image(x, y, 'particle_star').setBlendMode('ADD').setScale(0.4).setAlpha(0);
      this.tweens.add({ targets: st, x: x - 320, y: y + 170, alpha: { from: 1, to: 0 }, scale: 0.1, duration: 900, ease: 'Quad.easeIn', onComplete: () => st.destroy() });
    };
    this.time.addEvent({ delay: 4200, loop: true, callback: shoot });
  }

  /** Isla en la que toca jugar: la pedida (si está abierta) o la primera abierta sin completar */
  pickCurrent() {
    const open = this.worlds.filter((w) => w.unlocked);
    const asked = open.find((w) => w.id === this.focus);
    if (asked) return asked.id;
    const next = open.find((w) => !w.complete);
    return next ? next.id : open.length ? open[open.length - 1].id : 9;
  }

  // ---------------------------------------------------------------------------
  // Caminos de luz entre islas (chispas que viajan hacia el siguiente mundo abierto)
  // ---------------------------------------------------------------------------
  makePaths() {
    const ids = this.worlds.map((w) => w.id);
    for (let i = 0; i + 1 < ids.length; i++) {
      const to = this.worlds[i + 1];
      if (!to.unlocked) continue;
      const a = HUB_ISLANDS[ids[i]];
      const b = HUB_ISLANDS[ids[i + 1]];
      const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(a.x + 110, a.y + 70), new Phaser.Math.Vector2((a.x + b.x) / 2, Math.max(a.y, b.y) + 150), new Phaser.Math.Vector2(b.x - 110, b.y + 70));
      for (let k = 0; k < 4; k++) {
        const dot = this.add.image(a.x, a.y, 'particle_star').setBlendMode('ADD').setScale(0.3).setDepth(D.fx).setTint(b.glow);
        const o = { t: 0 };
        this.tweens.add({
          targets: o,
          t: 1,
          duration: 2600,
          repeat: -1,
          delay: k * 650,
          onUpdate: () => {
            const p = curve.getPoint(o.t);
            dot.setPosition(p.x, p.y).setAlpha(Math.sin(o.t * Math.PI));
          },
        });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Islas
  // ---------------------------------------------------------------------------
  makeIsland(w, i) {
    const cfg = HUB_ISLANDS[w.id];
    if (!cfg) return;
    const isl = { id: w.id, w, cfg, objs: [] };
    this.islands[w.id] = isl;
    const pct = Endgame.worldPercent(w.id);
    isl.percent = pct;
    isl.state = !w.unlocked ? 'locked' : w.complete ? 'complete' : 'open';

    if (w.unlocked) {
      // halo que late y partículas propias de cada mundo
      const halo = this.add.image(cfg.x, cfg.y, PlaceholderFactory.ensure(this, 'fx_sec_glow') || 'fx_sec_glow').setBlendMode('ADD').setTint(cfg.glow).setDepth(D.fog);
      halo.setScale((cfg.r * 3.1) / halo.width).setAlpha(w.id === this.current ? 0.42 : 0.22);
      this.tweens.add({ targets: halo, alpha: halo.alpha * 0.45, scale: halo.scale * 1.08, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 250 });
      const p = this.add.particles(cfg.x, cfg.y, cfg.fx, {
        x: { min: -cfg.r * 0.8, max: cfg.r * 0.8 },
        y: { min: -cfg.r * 0.5, max: cfg.r * 0.6 },
        speedY: { min: -46, max: -18 },
        speedX: { min: -10, max: 10 },
        lifespan: 2600,
        scale: { start: cfg.fx === 'particle_star' ? 0.3 : 0.16, end: 0 },
        alpha: { start: 0.9, end: 0 },
        rotate: { min: -40, max: 40 },
        frequency: 480,
        tint: cfg.fxTint,
      });
      p.setDepth(D.fx);
    } else {
      // niebla oscura y candado: todavía no se puede entrar
      const gk = PlaceholderFactory.ensure(this, 'eh_fog') || 'eh_fog';
      for (let k = 0; k < 3; k++) {
        const fog = this.add.image(cfg.x + (k - 1) * 46, cfg.y + 24 + (k % 2) * 30, gk).setDepth(D.fog).setAlpha(0.6);
        fog.setScale((cfg.r * (3.3 - k * 0.3)) / fog.width);
        this.tweens.add({ targets: fog, x: fog.x + (k % 2 ? 22 : -22), alpha: 0.46, duration: 3200 + k * 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      const lock = fit(this.add.image(cfg.x, cfg.y, 'icon_lock4'), 110).setDepth(D.fx);
      this.tweens.add({ targets: lock, y: cfg.y - 10, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 200 });
      isl.lock = lock;
    }

    // placa de estado
    const c = this.add.container(cfg.plate.x, cfg.plate.y).setDepth(D.plate);
    const pw = 300;
    const ph = 116;
    const pg = this.add.graphics();
    pg.fillStyle(0x000000, 0.35).fillRoundedRect(-pw / 2, -ph / 2 + 8, pw, ph, 22);
    pg.fillStyle(COLORS.border, 1).fillRoundedRect(-pw / 2 - 4, -ph / 2 - 4, pw + 8, ph + 8, 24);
    pg.fillStyle(w.unlocked ? 0xfff6e5 : 0xb9c2d6, 1).fillRoundedRect(-pw / 2, -ph / 2, pw, ph, 20);
    pg.fillStyle(w.unlocked ? w.world.color : 0x6b7694, 1).fillRoundedRect(-pw / 2, -ph / 2, pw, 34, { tl: 20, tr: 20, bl: 0, br: 0 });
    c.add(pg);
    c.add(Theme.text(this, 0, -ph / 2 + 17, `Mundo ${w.id}`, { size: 22, style: 'heading', color: '#FFFFFF', stroke: '#3a2a12', strokeThickness: 4 }));
    const name = Theme.text(this, 0, -8, w.world.name, { size: 23, style: 'heading', color: w.unlocked ? '#2B2D42' : '#3d4660' });
    if (name.width > pw - 20) name.setScale((pw - 20) / name.width);
    c.add(name);
    if (w.unlocked) {
      // barra de porcentaje y estrellas
      const bx = -pw / 2 + 18;
      const bw = 150;
      pg.fillStyle(COLORS.border, 1).fillRoundedRect(bx - 2, 20, bw + 4, 24, 12);
      pg.fillStyle(0xe6dcc6, 1).fillRoundedRect(bx, 22, bw, 20, 10);
      if (pct > 0) pg.fillStyle(w.complete ? COLORS.gold : COLORS.ok, 1).fillRoundedRect(bx, 22, Math.max(20, (bw * pct) / 100), 20, 10);
      c.add(Theme.text(this, bx + bw / 2, 32, `${pct} %`, { size: 18, style: 'heading', color: '#2B2D42' }));
      c.add(fit(this.add.image(bx + bw + 28, 32, 'icon_star'), 30));
      c.add(Theme.text(this, bx + bw + 46, 32, `${w.stars}/${w.maxStars}`, { size: 21, style: 'heading', color: '#5D3A1A' }).setOrigin(0, 0.5));
    } else {
      c.add(Theme.text(this, 0, 32, `Completa el mundo ${w.world.requiresWorld}`, { size: 21, color: '#3d4660' }));
    }
    isl.plate = c;
    isl.objs.push(c);

    // insignias sobre la isla: completada (laurel) y versión ascendida abierta
    if (w.complete) {
      const lau = fit(this.add.image(cfg.x - cfg.r * 0.62, cfg.y - cfg.r * 0.78, 'icon_laurel'), 92).setDepth(D.marker);
      this.tweens.add({ targets: lau, angle: { from: -5, to: 5 }, duration: 1700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      isl.laurel = lau;
    }
    if (w.unlocked && w.ascended.total > 0 && w.ascended.unlocked) {
      const ab = new Button(this, cfg.x + cfg.r * 0.66, cfg.y - cfg.r * 0.8, { width: 92, height: 92, color: 'teal', icon: 'mode_ascended', iconSize: 66, onClick: () => this.goAscended(w.id) });
      ab.setDepth(D.marker);
      const tag = Theme.text(this, ab.x, ab.y + 60, `Ascendido ${w.ascended.done}/${w.ascended.total}`, { size: 19, style: 'heading', color: '#FFFFFF', stroke: '#0b4a45', strokeThickness: 5 }).setDepth(D.marker);
      if (!w.ascended.done) this.tweens.add({ targets: ab, scale: 1.1, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      isl.ascBtn = ab;
      isl.objs.push(tag);
    }

    // zona táctil de la isla (y de su placa)
    const zone = this.add.zone(cfg.x, cfg.y, cfg.r * 2, cfg.r * 2).setInteractive({ useHandCursor: true });
    zone.on('pointerup', () => this.tapIsland(w.id));
    c.setSize(pw, ph).setInteractive({ useHandCursor: true });
    c.on('pointerup', () => this.tapIsland(w.id));
    isl.zone = zone;

    // entrada
    c.setScale(0.5).setAlpha(0);
    this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 420, delay: 250 + i * 130, ease: 'Back.easeOut' });
  }

  /** El avatar del jugador espera dando saltitos en la isla actual */
  makeMarker() {
    const cfg = HUB_ISLANDS[this.current];
    if (!cfg) return;
    let tex = 'bird_red';
    try {
      const b = getBird(Profile.summary().avatar);
      if (b && this.textures.exists(b.texture)) tex = b.texture;
    } catch (e) {
      /* sin perfil: Rojo */
    }
    if (!this.textures.exists(tex)) return;
    const y0 = cfg.y - cfg.r * 0.52;
    const sh = this.add.ellipse(cfg.x, y0 + 40, 70, 18, 0x000000, 0.35).setDepth(D.marker);
    const bird = fit(this.add.image(cfg.x, y0, tex), 86).setDepth(D.marker + 1);
    this.tweens.add({ targets: bird, y: y0 - 26, duration: 420, yoyo: true, repeat: -1, ease: 'Quad.easeOut', repeatDelay: 500 });
    this.tweens.add({ targets: sh, scaleX: 0.7, alpha: 0.2, duration: 420, yoyo: true, repeat: -1, ease: 'Quad.easeOut', repeatDelay: 500 });
    this.marker = bird;
  }

  tapIsland(id) {
    if (this.modal || this.__modals) return;
    const isl = this.islands[id];
    if (!isl) return;
    if (!isl.w.unlocked) {
      AudioManager.play('eh_locked');
      if (isl.lock) this.tweens.add({ targets: isl.lock, x: isl.cfg.x + 10, duration: 50, yoyo: true, repeat: 3, onComplete: () => (isl.lock.x = isl.cfg.x) });
      Toast.show(this, `Completa antes el mundo ${isl.w.world.requiresWorld}`, { icon: 'icon_lock4', color: COLORS.enemy });
      return;
    }
    AudioManager.play('eh_island');
    this.openWorld(id);
  }

  goAscended(id) {
    if (this.modal || this.__modals) return;
    Transitions.go(this, 'LevelSelect', { worldId: id, ascended: true });
  }

  // ---------------------------------------------------------------------------
  // Ficha de un mundo
  // ---------------------------------------------------------------------------
  openWorld(id) {
    const isl = this.islands[id];
    if (!isl || !isl.w.unlocked || this.modal) return null;
    const w = isl.w;
    const boss = getEndgameBoss(w.world.finalBoss);
    const m = Modal.open(this, { w: 1180, h: 640, title: w.world.name, ribbonColor: Phaser.Display.Color.ValueToColor(w.world.color).darken(12).color, onClose: () => (this.modal = null) });
    this.modal = m;
    AudioManager.play('eh_open');
    const p = m.panel;
    // retrato del jefe final
    const disc = this.add.graphics();
    disc.fillStyle(COLORS.border, 1).fillCircle(-390, -40, 168);
    disc.fillStyle(Phaser.Display.Color.ValueToColor(w.world.color).darken(35).color, 1).fillCircle(-390, -40, 160);
    disc.fillStyle(w.world.color, 0.55).fillCircle(-390, -40, 130);
    p.add(disc);
    if (boss) {
      const tex = PlaceholderFactory.ensure(this, boss.texture) || boss.texture;
      if (this.textures.exists(tex)) {
        const im = fit(this.add.image(-390, -44, tex), 290);
        p.add(im);
        this.tweens.add({ targets: im, y: -56, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      p.add(Theme.text(this, -390, 150, w.complete ? `¡Venciste a ${boss.short}!` : `Jefe final: ${boss.short}`, { size: 26, style: 'heading', color: w.complete ? '#1E8E4E' : '#8A5A2B' }));
    }
    // descripción y progreso
    p.add(Theme.text(this, 170, -200, w.world.description || '', { size: 27, color: '#5D3A1A', wrap: 700 }));
    const rows = [
      ['Niveles superados', `${w.done} de ${w.total}`],
      ['Estrellas', `${w.stars} de ${w.maxStars}`],
      ['Versión ascendida', w.ascended.total ? (w.ascended.unlocked ? `${w.ascended.done} de ${w.ascended.total}  ·  ${w.ascended.stars} estrellas` : 'Se abre al vencer al jefe') : 'Próximamente'],
    ];
    rows.forEach(([k, v], i) => {
      const y = -100 + i * 48;
      p.add(Theme.text(this, -150, y, k, { size: 26, style: 'heading', color: '#2B2D42' }).setOrigin(0, 0.5));
      p.add(Theme.text(this, 510, y, v, { size: 26, color: '#5D3A1A' }).setOrigin(1, 0.5));
    });
    const bar = this.add.graphics();
    const bx = -150;
    const bw = 660;
    bar.fillStyle(COLORS.border, 1).fillRoundedRect(bx - 3, 57, bw + 6, 40, 20);
    bar.fillStyle(0xe6dcc6, 1).fillRoundedRect(bx, 60, bw, 34, 17);
    if (isl.percent > 0) bar.fillStyle(w.complete ? COLORS.gold : COLORS.ok, 1).fillRoundedRect(bx, 60, Math.max(34, (bw * isl.percent) / 100), 34, 17);
    p.add(bar);
    p.add(Theme.text(this, bx + bw / 2, 77, `${isl.percent} % completado`, { size: 24, style: 'heading', color: '#2B2D42' }));
    // botones
    const asc = w.ascended;
    const canAsc = asc.total > 0 && asc.unlocked;
    p.add(new Button(this, -400, 236, { text: 'Cerrar', width: 240, height: 88, color: 'blue', fontSize: 32, onClick: () => m.close() }));
    p.add(
      new Button(this, -30, 236, {
        text: 'Ascendido',
        width: 400,
        height: 88,
        color: canAsc ? 'teal' : 'grey',
        icon: canAsc ? 'mode_ascended' : 'icon_lock4',
        iconSize: 58,
        fontSize: 32,
        onClick: () => {
          if (canAsc) Transitions.go(this, 'LevelSelect', { worldId: id, ascended: true });
          else {
            AudioManager.play('eh_locked');
            Toast.show(this, asc.total ? `Vence a ${boss ? boss.short : 'al jefe'} para abrir la versión ascendida` : 'Este mundo aún no tiene versión ascendida', { icon: 'icon_lock4', color: COLORS.enemy });
          }
        },
      }),
    );
    const play = new Button(this, 380, 236, { text: '¡Jugar!', width: 360, height: 100, color: 'ok', drawIcon: 'play', fontSize: 44, onClick: () => Transitions.go(this, 'LevelSelect', { worldId: id }) });
    p.add(play);
    this.tweens.add({ targets: play, scale: 1.05, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 500 });
    m.worldId = id;
    return m;
  }

  // ---------------------------------------------------------------------------
  // Barra inferior: guaridas, torre, supervivencia, desafíos y rangos
  // ---------------------------------------------------------------------------
  makeDock() {
    const lairs = Endgame.lairs();
    const tw = Tower.records();
    const sv = Survival.records();
    let leg = [];
    let rank = null;
    let nextRank = null;
    try {
      leg = Legendary.list();
      rank = Ranks.current();
      nextRank = Ranks.next();
    } catch (e) {
      console.warn('[EndgameHub] rangos/desafíos', e);
    }
    const lairWins = lairs.filter((l) => l.wins > 0).length;
    const lairOpen = lairs.some((l) => l.unlocked);
    const items = [
      { id: 'lairs', name: 'Guaridas', sub: lairOpen ? `Jefes vencidos: ${lairWins}/${lairs.length}` : 'Completa el mundo 9', icon: 'boss_spiderqueen', dark: !lairOpen, color: 0xd9534f, go: () => this.openLairs() },
      { id: 'tower', name: 'Torre del Caos', sub: `Mejor piso: ${tw.bestFloor}`, icon: 'mode_tower', color: 0x7e57c2, go: () => Transitions.go(this, 'Tower', {}) },
      { id: 'survival', name: 'Supervivencia', sub: `Mejor oleada: ${sv.bestWave}`, icon: 'mode_survival', color: 0x2f7fd6, go: () => Transitions.go(this, 'Survival', {}) },
      { id: 'legendary', name: 'Desafíos', sub: `Superados: ${leg.filter((c) => c.state && c.state.done).length}/${leg.length || 7}`, icon: 'mode_legendary', color: 0xe08a00, go: () => Transitions.go(this, 'LegendaryChallenges', {}) },
      { id: 'ranks', name: 'Rangos', sub: rank ? `Rango ${rank.name}` : nextRank ? `Siguiente: ${nextRank.name}` : 'Sin rango', icon: (rank && rank.texture) || 'rank_bronze', dark: !rank, color: 0x1ea59a, go: () => Transitions.go(this, 'Profile', { tab: 'ranks' }) },
    ];
    const cw = 296;
    const ch = 118;
    const gap = 14;
    const x0 = GAME_W / 2 - ((cw + gap) * (items.length - 1)) / 2;
    items.forEach((it, i) => {
      const x = x0 + i * (cw + gap);
      const y = 822;
      const c = this.add.container(x, y + 160).setDepth(D.dock);
      const g = this.add.graphics();
      g.fillStyle(0x000000, 0.35).fillRoundedRect(-cw / 2, -ch / 2 + 8, cw, ch, 26);
      g.fillStyle(COLORS.border, 1).fillRoundedRect(-cw / 2 - 4, -ch / 2 - 4, cw + 8, ch + 8, 28);
      g.fillStyle(Phaser.Display.Color.ValueToColor(it.color).darken(25).color, 1).fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 24);
      g.fillStyle(it.color, 1).fillRoundedRect(-cw / 2, -ch / 2, cw, ch - 8, 24);
      g.fillStyle(0xffffff, 0.22).fillRoundedRect(-cw / 2 + 12, -ch / 2 + 8, cw - 24, 18, 9);
      g.fillStyle(0xffffff, 0.92).fillCircle(-cw / 2 + 62, -4, 48);
      c.add(g);
      const tex = PlaceholderFactory.ensure(this, it.icon) || it.icon;
      if (this.textures.exists(tex)) {
        const im = fit(this.add.image(-cw / 2 + 62, -4, tex), 84);
        if (it.dark) im.setTint(0x55607a);
        c.add(im);
      }
      const nm = Theme.text(this, 44, -24, it.name, { size: 27, style: 'heading', color: '#FFFFFF', stroke: '#2a1a08', strokeThickness: 5 });
      if (nm.width > cw - 130) nm.setScale((cw - 130) / nm.width);
      c.add(nm);
      const sb = Theme.text(this, 44, 16, it.sub, { size: 20, color: '#FFF6E5', stroke: '#2a1a08', strokeThickness: 4 });
      if (sb.width > cw - 126) sb.setScale((cw - 126) / sb.width);
      c.add(sb);
      c.setSize(cw, ch).setInteractive({ useHandCursor: true });
      c.on('pointerdown', () => this.tweens.add({ targets: c, scale: 0.95, duration: 70 }));
      c.on('pointerout', () => this.tweens.add({ targets: c, scale: 1, duration: 120 }));
      c.on('pointerup', () => {
        this.tweens.add({ targets: c, scale: 1, duration: 120 });
        if (this.modal || this.__modals) return;
        AudioManager.play('click');
        it.go();
      });
      this.tweens.add({ targets: c, y, duration: 460, delay: 500 + i * 90, ease: 'Back.easeOut' });
      this.dock.push({ id: it.id, container: c, go: it.go, sub: it.sub });
    });
  }

  /** Progreso global y acceso a la Colección del Multiverso */
  makeHeader() {
    const sum = Endgame.summary();
    const t = Theme.text(this, GAME_W / 2, 136, `Segunda aventura  ·  ${sum.percent} % completado  ·  Mundos ${sum.worldsDone}/${sum.worlds}`, { size: 28, style: 'heading', color: '#FFFFFF', stroke: '#1b1440', strokeThickness: 7 });
    t.setDepth(DEPTHS.hud);
    const col = Endgame.collection();
    const ready = col.complete && !col.claimed;
    const b = new Button(this, GAME_W - 170, 146, { text: `Colección ${col.got}/${col.total}`, width: 300, height: 66, color: ready ? 'gold' : 'purple', icon: 'icon_trophy4', iconSize: 46, fontSize: 25, onClick: () => this.openCollection() });
    b.setDepth(DEPTHS.hud);
    if (ready) this.tweens.add({ targets: b, scale: 1.08, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.collectionBtn = b;
  }

  // ---------------------------------------------------------------------------
  // Guaridas de los seis jefes adicionales
  // ---------------------------------------------------------------------------
  openLairs() {
    if (this.modal) return null;
    const lairs = Endgame.lairs();
    const m = Modal.open(this, { w: 1440, h: 730, title: 'Guaridas de los jefes', ribbonColor: 0xb53a36, onClose: () => (this.modal = null) });
    this.modal = m;
    AudioManager.play('eh_open');
    const p = m.panel;
    const cw = 440;
    const ch = 250;
    lairs.forEach((l, i) => {
      const x = (i % 3 - 1) * (cw + 20);
      const y = -196 + Math.floor(i / 3) * (ch + 18) + 60;
      const g = this.add.graphics();
      g.fillStyle(COLORS.border, 1).fillRoundedRect(x - cw / 2 - 3, y - ch / 2 - 3, cw + 6, ch + 6, 22);
      g.fillStyle(l.unlocked ? 0xfffaf0 : 0xc9d0dc, 1).fillRoundedRect(x - cw / 2, y - ch / 2, cw, ch, 20);
      g.fillStyle(l.unlocked ? l.boss.color : 0x7a849c, 0.35).fillCircle(x - cw / 2 + 92, y - 26, 78);
      p.add(g);
      const tex = PlaceholderFactory.ensure(this, l.boss.texture) || l.boss.texture;
      if (this.textures.exists(tex)) {
        const im = fit(this.add.image(x - cw / 2 + 92, y - 28, tex), 160);
        if (!l.unlocked) im.setTintFill(0x2c3550);
        p.add(im);
      }
      const nm = Theme.text(this, x + 86, y - 88, l.unlocked ? l.boss.short : '???', { size: 27, style: 'heading', color: '#2B2D42' });
      if (nm.width > 250) nm.setScale(250 / nm.width);
      p.add(nm);
      const info = l.unlocked ? (l.wins ? `Victorias: ${l.wins}\nRécord: ${fmtTime(l.bestTime)}` : '¡Todavía sin vencer!') : `Completa el mundo ${l.requiresWorld}`;
      p.add(Theme.text(this, x + 86, y - 28, info, { size: 22, color: '#5D3A1A', wrap: 250 }));
      if (l.unlocked) {
        const two = l.wins > 0;
        p.add(new Button(this, two ? x - 108 : x, y + 78, { text: 'Luchar', width: two ? 196 : 300, height: 72, color: 'primary', fontSize: 28, onClick: () => Endgame.playLair(this, l.id) }));
        if (two) p.add(new Button(this, x + 104, y + 78, { text: 'Legendaria', width: 216, height: 72, color: 'purple', fontSize: 25, onClick: () => Endgame.playLair(this, l.id, { variant: 'legendary' }) }));
      } else {
        p.add(fit(this.add.image(x - 70, y + 78, 'icon_lock4'), 54));
        p.add(Theme.text(this, x + 40, y + 78, 'Cerrada', { size: 28, style: 'heading', color: '#55607a' }));
      }
    });
    p.add(new Button(this, 0, 318, { text: 'Cerrar', width: 260, height: 74, color: 'blue', fontSize: 30, onClick: () => m.close() }));
    m.kind = 'lairs';
    return m;
  }

  // ---------------------------------------------------------------------------
  // Colección del Multiverso
  // ---------------------------------------------------------------------------
  openCollection() {
    if (this.modal) return null;
    const col = Endgame.collection();
    const m = Modal.open(this, { w: 1240, h: 690, title: col.name, ribbonColor: 0x3949ab, onClose: () => (this.modal = null) });
    this.modal = m;
    AudioManager.play('eh_open');
    const p = m.panel;
    p.add(Theme.text(this, 0, -236, 'Completa los cuatro mundos legendarios y consigue una reliquia de cada uno.', { size: 26, color: '#5D3A1A', wrap: 1100 }));
    col.pieces.forEach((pc, i) => {
      const x = (i - 1.5) * 280;
      const y = -90;
      const g = this.add.graphics();
      g.fillStyle(COLORS.border, 1).fillCircle(x, y, 96);
      g.fillStyle(pc.got ? 0xfff3c4 : 0x2a3350, 1).fillCircle(x, y, 90);
      if (pc.got) g.lineStyle(6, COLORS.gold, 1).strokeCircle(x, y, 84);
      p.add(g);
      const tex = PlaceholderFactory.ensure(this, pc.texture) || pc.texture;
      if (this.textures.exists(tex)) {
        const im = fit(this.add.image(x, y, tex), 130);
        if (!pc.got) im.setTintFill(0x4a5578);
        else this.tweens.add({ targets: im, y: y - 8, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 160 });
        p.add(im);
      }
      p.add(Theme.text(this, x, y + 122, pc.got ? pc.name : '???', { size: 23, style: 'heading', color: pc.got ? '#2B2D42' : '#7a849c' }));
      p.add(Theme.text(this, x, y + 152, pc.world.name, { size: 18, color: '#8A5A2B', wrap: 260 }));
    });
    // premio
    const g2 = this.add.graphics();
    g2.fillStyle(COLORS.border, 1).fillRoundedRect(-563, 113, 1126, 124, 22);
    g2.fillStyle(0xefe4ff, 1).fillRoundedRect(-560, 116, 1120, 118, 20);
    p.add(g2);
    p.add(Theme.text(this, -440, 175, 'Premio de\ncolección', { size: 26, style: 'heading', color: '#3949AB' }));
    const rw = col.reward;
    const wtex = PlaceholderFactory.ensure(this, rw.cosmeticTexture) || rw.cosmeticTexture;
    if (this.textures.exists(wtex)) p.add(fit(this.add.image(-250, 175, wtex), 104));
    p.add(Theme.text(this, -110, 175, rw.cosmeticName, { size: 22, style: 'heading', color: '#2B2D42', wrap: 160 }));
    const ctex = PlaceholderFactory.ensure(this, 'chest_legend_closed') || 'chest_legend_closed';
    if (this.textures.exists(ctex)) p.add(fit(this.add.image(60, 175, ctex), 100));
    p.add(Theme.text(this, 190, 175, 'Cofre\nlegendario', { size: 22, style: 'heading', color: '#2B2D42' }));
    if (this.textures.exists('icon_coin')) p.add(fit(this.add.image(330, 175, 'icon_coin'), 60));
    p.add(Theme.text(this, 440, 175, `${rw.coins} monedas\n${rw.gems} gemas`, { size: 22, style: 'heading', color: '#2B2D42' }));
    // acción
    p.add(new Button(this, -330, 292, { text: 'Cerrar', width: 240, height: 76, color: 'blue', fontSize: 30, onClick: () => m.close() }));
    if (col.claimed) p.add(Theme.text(this, 150, 292, '¡Colección completada y premio recogido!', { size: 28, style: 'heading', color: '#1E8E4E' }));
    else if (col.complete) {
      const cb = new Button(this, 150, 292, { text: '¡Recoger premio!', width: 440, height: 86, color: 'gold', fontSize: 36, onClick: () => m.close(() => this.scene.start('EndgameCinema', { kind: 'collection' })) });
      p.add(cb);
      this.tweens.add({ targets: cb, scale: 1.06, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    } else p.add(Theme.text(this, 150, 292, `Reliquias: ${col.got} de ${col.total}. ¡Sigue explorando!`, { size: 28, style: 'heading', color: '#8A5A2B' }));
    m.kind = 'collection';
    return m;
  }

  // ---------------------------------------------------------------------------
  // QA
  // ---------------------------------------------------------------------------
  hubState() {
    return {
      locked: !!this.locked,
      current: this.current || null,
      modal: this.modal ? this.modal.kind || (this.modal.worldId ? `world:${this.modal.worldId}` : 'modal') : null,
      islands: Object.values(this.islands || {}).map((i) => ({ id: i.id, state: i.state, percent: i.percent, stars: i.w.stars, x: i.cfg.x, y: i.cfg.y, ascended: !!i.ascBtn })),
      dock: (this.dock || []).map((d) => ({ id: d.id, sub: d.sub, x: d.container.x, y: d.container.y })),
    };
  }
}
