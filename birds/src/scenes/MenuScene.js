// MENÚ PRINCIPAL 4.0 (agente menu).
// Siete accesos, ni uno más: JUGAR, ÁLBUM, PERSONALIZACIÓN (vestidor), TIENDA, LOGROS, ENDGAME (un botón de misterio
// con candado hasta que se desbloquea) y PERFIL (el botón y la tarjeta del jugador llevan al mismo sitio).
//   · JUGAR abre «¿A qué jugamos?»: Aventura (mapa), Continuar, Desafíos, Entrenar y Misiones.
//   · El engranaje abre Ajustes; allí están las Estadísticas para el profesor y las Novedades.
//   · Exploración, Secretos y Descubrimientos ya no tienen botón propio: viven en el mapa (botón «Diario» y nodos
//     secretos) y en el Álbum («Diario del explorador»).
// Fondo `bg_menu` con capas (rayos de sol, nubes, hojas, pétalos, destellos) y un leve paralaje con el cursor.
// Los pájaros del jugador, con lo que llevan equipado, miran al cursor o al dedo, saltan cuando se pasa por un
// botón o se les toca, y de vez en cuando uno cruza volando.
// Indicadores: cofre en la pradera con los cofres por abrir, globos en los botones (misiones por cobrar, premios
// del álbum, novedades del mapa, del perfil y del endgame).
// Ventana «¡Novedades 4.0!» una sola vez (save.news.v4); se puede volver a ver con la chapa «4.0» del logotipo.
// QA: scene.menuState() · scene.tiles[id] · scene.hero · scene.openPlay() → scene.playButtons · scene.gearBtn ·
//     scene.card · scene.chestSpot · scene.showNews(4 | 3 | 2) · __MB.menu().
import AssetLoader from '../core/AssetLoader.js';
import { GAME_W, GAME_H, COLORS, FONTS } from '../config/constants.js';
import SaveManager from '../core/SaveManager.js';
import { Overlay } from './OverlayScene.js';
import AudioManager from '../core/AudioManager.js';
import { BIRDS } from '../data/birds.js';
import Theme from '../ui/Theme.js';
import Button from '../ui/Button.js';
import Transitions from '../ui/Transitions.js';
import { makeProfileTag } from '../ui/ProfileTag.js'; // 4.0: título y rango del perfil
import { makeCounter, fitImage } from '../ui/TopBar.js';
import { continueTarget, levelId, xpForLevel, hasProgress, pendingMapReveals } from '../ui/MapProgress.js';
import EventBus from '../core/EventBus.js';
import { initProgression, Progression, DailyMissions, Chests } from '../progression/index.js';
import Modal from '../ui/Modal.js';
import Toast from '../ui/Toast.js';
import { ensureChallengeArt, medalCounts } from './ChallengesScene.js';
import { CHALLENGES } from '../data/challenges.js';
import { WORLDS } from '../data/worlds.js';
import { ACHIEVEMENTS } from '../data/achievements.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import Exploration from '../progression/Exploration.js'; // 3.0 (pickups): fondos alternativos
import { makeRoundedThumb } from '../ui/Thumbs.js';
import { SECRET_LEVELS } from '../data/levels/secret/index.js'; // 3.0: ventana de novedades
import Endgame from '../progression/Endgame.js';
import Profile from '../progression/Profile.js';
import Ranks from '../progression/Ranks.js';
import AlbumCatalog from '../progression/AlbumCatalog.js';
import { makeCosmeticPreview } from '../ui/CosmeticRenderer.js';

/** Marcas de "ya visto" (claves del guardado que las migraciones conservan) */
function newsFlags() {
  const s = SaveManager.get();
  if (!s.news || typeof s.news !== 'object') s.news = {};
  return s.news;
}

/** Llama a `fn` y devuelve `fallback` si otro módulo falla: el menú nunca se rompe por un indicador */
function safe(fn, fallback) {
  try {
    const v = fn();
    return v == null ? fallback : v;
  } catch (e) {
    return fallback;
  }
}

/** Crea (una vez) iconos vectoriales blancos que no existen como arte: engranaje y gráfica */
export function ensureMenuIcons(scene) {
  if (!scene.textures.exists('ui_gear')) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    const c = 48;
    g.fillStyle(0xffffff, 1);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const pts = [];
      for (const [da, r] of [[-0.2, 30], [-0.13, 43], [0.13, 43], [0.2, 30]]) pts.push({ x: c + Math.cos(a + da) * r, y: c + Math.sin(a + da) * r });
      g.fillPoints(pts, true);
    }
    g.fillCircle(c, c, 33);
    g.fillStyle(0x000000, 1);
    g.generateTexture('ui_gear_tmp', 96, 96);
    g.clear();
    // agujero central: lo dibujamos en un canvas para poder "borrar"
    const tex = scene.textures.createCanvas('ui_gear', 96, 96);
    const ctx = tex.getContext();
    ctx.drawImage(scene.textures.get('ui_gear_tmp').getSourceImage(), 0, 0);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(c, c, 13, 0, Math.PI * 2);
    ctx.fill();
    tex.refresh();
    scene.textures.remove('ui_gear_tmp');
    g.destroy();
  }
  if (!scene.textures.exists('ui_chart')) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(8, 50, 20, 38, 5);
    g.fillRoundedRect(38, 28, 20, 60, 5);
    g.fillRoundedRect(68, 8, 20, 80, 5);
    g.generateTexture('ui_chart', 96, 96);
    g.destroy();
  }
}

// ---------------------------------------------------------------------------
// Botones del menú
// ---------------------------------------------------------------------------
const UI = 10; // profundidad de la interfaz (por encima de la pradera y sus pájaros)
const TILE_W = 242; // (lienzo de 1600 × 900)
const TILE_H = 148;
const TILE_Y = 786;
const HERO_Y = 424;

/** Los seis botones de la fila inferior (JUGAR va aparte, en grande) */
const TILES = [
  { id: 'album', label: 'ÁLBUM', scene: 'Album', icon: 'menu_album', color: [0xc98a55, 0x7a4a26], trans: { style: 'curtain', color: 0x4a2c14 } },
  { id: 'custom', label: 'PERSONALIZACIÓN', scene: 'Wardrobe', icon: 'menu_custom', color: [0xa97be8, 0x6b3fb0], trans: { style: 'iris', color: 0x3d2470 } },
  { id: 'shop', label: 'TIENDA', scene: 'Shop', icon: 'menu_shop', color: [0xffb72e, 0xc27500], trans: { style: 'curtain', color: 0x6b3d08 } },
  { id: 'achievements', label: 'LOGROS', scene: 'Achievements', icon: 'menu_achievements', color: [0xff7fb2, 0xc23f76], trans: {} },
  { id: 'endgame', label: 'ENDGAME', scene: 'EndgameHub', icon: 'menu_endgame', color: [0x7c63ea, 0x3c2a96], trans: { style: 'portal', color: 0x2a1458 } },
  { id: 'profile', label: 'PERFIL', scene: 'Profile', icon: 'menu_profile', color: [0x3fbdf5, 0x0277bd], trans: { style: 'iris', color: 0x0b3d66 } },
];
const LOCKED_COLOR = [0x8b86a8, 0x4d4868];

/**
 * Botón ilustrado del menú: tarjeta de color con base, icono que sobresale por arriba y rótulo.
 * Se hunde al pulsar, crece y menea el icono al pasar por encima, y tiene brillo (shine()) y globo (setBadge()).
 */
class MenuTile extends Phaser.GameObjects.Container {
  constructor(scene, x, y, o = {}) {
    super(scene, x, y);
    this.opts = o;
    this.id = o.id;
    this.w = o.w || TILE_W;
    this.h = o.h || TILE_H;
    this.enabled = true;
    const [col, dark] = o.color || [COLORS.primary, COLORS.primaryDark];
    this.col = col;
    this.dark = dark;
    this.bg = scene.add.graphics();
    this.inner = scene.add.container(0, 0);
    this.face = scene.add.graphics();
    this.inner.add(this.face);
    this.add([this.bg, this.inner]);
    this.draw(false);

    // brillo diagonal que cruza la tarjeta
    PlaceholderFactory.ensure(scene, 'fx_menu_shine');
    this.shineImg = scene.add.image(0, 0, 'fx_menu_shine').setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    this.shineImg.setDisplaySize(this.h * 0.42, this.h - 14);
    this.inner.add(this.shineImg);

    PlaceholderFactory.ensure(scene, o.icon);
    this.icon = fitImage(scene.add.image(o.iconX ?? 0, o.iconY ?? -36, o.icon), o.iconSize || 128);
    this.iconBase = { x: this.icon.x, y: this.icon.y, scale: this.icon.scale };
    this.inner.add(this.icon);
    const fs = o.fontSize || 27;
    this.label = scene.add
      .text(o.labelX ?? 0, o.labelY ?? 45, o.label, {
        fontFamily: FONTS.title,
        fontStyle: 'bold',
        fontSize: `${fs}px`,
        color: '#FFFFFF',
        stroke: Phaser.Display.Color.IntegerToColor(dark).rgba,
        strokeThickness: Math.max(6, Math.round(fs / 5)),
      })
      .setOrigin(0.5);
    this.label.setShadow(0, 3, 'rgba(0,0,0,0.3)', 0, true, false);
    const room = o.labelRoom || this.w - 24;
    if (this.label.width > room) this.label.setScale(room / this.label.width);
    this.inner.add(this.label);

    // el icono flota un poco en reposo
    this.idle = scene.tweens.add({ targets: this.icon, y: this.iconBase.y - 7, duration: 1300 + (o.index || 0) * 110, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    this.setSize(this.w, this.h + (o.hitExtra ?? 40));
    this.setInteractive({ useHandCursor: true });
    this.pressed = false;
    this.on('pointerover', () => {
      if (!this.enabled) return;
      this.tweenScale(1.07, 130);
      this.wiggle();
      this.shine();
      AudioManager.play('menu_hover', { minGap: 0.08 });
      if (o.onHover) o.onHover(this);
    });
    this.on('pointerout', () => {
      this.pressed = false;
      this.draw(false);
      this.tweenScale(1, 130);
    });
    this.on('pointerdown', (p, lx, ly, ev) => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      if (!this.enabled) return;
      this.pressed = true;
      this.draw(true);
      this.tweenScale(0.95, 70);
    });
    this.on('pointerup', (p, lx, ly, ev) => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      if (!this.enabled || !this.pressed) return;
      this.pressed = false;
      this.draw(false);
      this.tweenScale(1.05, 90);
      this.click();
    });
    scene.add.existing(this);
  }

  /** Lo mismo que un toque (también lo usan las pruebas) */
  click() {
    AudioManager.unlock();
    if (this.opts.sfx !== false) AudioManager.play(this.opts.sfx || 'menu_select');
    if (this.opts.onClick) this.opts.onClick(this);
  }

  tweenScale(s, d) {
    if (!this.scene) return;
    if (this.scaleTween) this.scaleTween.stop();
    this.scaleTween = this.scene.tweens.add({ targets: this, scale: s, duration: d, ease: 'Quad.easeOut' });
  }

  draw(pressed) {
    const { w, h } = this;
    const r = 28;
    const depth = 10;
    const g = this.bg;
    const f = this.face;
    g.clear();
    f.clear();
    g.fillStyle(0x000000, 0.25).fillRoundedRect(-w / 2 + 3, -h / 2 + depth + 8, w, h, r);
    g.fillStyle(0x3b2414, 1).fillRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + depth + 8, r + 4);
    g.fillStyle(this.dark, 1).fillRoundedRect(-w / 2, -h / 2 + depth, w, h, r);
    this.inner.y = pressed ? depth - 3 : 0;
    f.fillStyle(this.dark, 1).fillRoundedRect(-w / 2, -h / 2, w, h, r);
    f.fillStyle(this.col, 1).fillRoundedRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10, r - 4);
    // mitad superior más clara y foco de luz detrás del icono
    f.fillStyle(0xffffff, 0.16).fillRoundedRect(-w / 2 + 5, -h / 2 + 5, w - 10, h * 0.5, { tl: r - 4, tr: r - 4, bl: 0, br: 0 });
    f.fillStyle(0xffffff, 0.3).fillRoundedRect(-w / 2 + 16, -h / 2 + 10, w - 32, 12, 6);
    f.fillStyle(0x000000, 0.12).fillRoundedRect(-w / 2 + 5, h / 2 - 5 - h * 0.36, w - 10, h * 0.36, { tl: 0, tr: 0, bl: r - 4, br: r - 4 });
  }

  /** El icono da un saltito y se menea */
  wiggle() {
    if (!this.scene || this.wiggling) return;
    this.wiggling = true;
    const b = this.iconBase;
    this.scene.tweens.add({ targets: this.icon, scale: b.scale * 1.14, duration: 130, yoyo: true, ease: 'Quad.easeOut' });
    this.scene.tweens.add({
      targets: this.icon,
      angle: { from: -9, to: 9 },
      duration: 110,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        this.wiggling = false;
        if (this.icon && this.icon.active) this.icon.setAngle(0).setScale(b.scale);
      },
    });
  }

  /** Brillo que cruza la tarjeta de izquierda a derecha */
  shine() {
    if (!this.scene || this.shining) return;
    this.shining = true;
    const s = this.shineImg;
    const span = this.w / 2 - this.h * 0.3;
    s.x = -span;
    s.setAlpha(0);
    this.scene.tweens.add({ targets: s, x: span, duration: 520, ease: 'Sine.easeInOut' });
    this.scene.tweens.add({ targets: s, alpha: 0.5, duration: 260, yoyo: true, onComplete: () => (this.shining = false) });
  }

  /** Globo rojo con un número (o un rótulo corto como «¡Nuevo!»); '' o 0 lo quita */
  setBadge(value) {
    const text = value ? String(value) : '';
    if (this.badgeText === text) return this;
    this.badgeText = text;
    if (this.badge) {
      this.badge.destroy();
      this.badge = null;
    }
    if (!text || !this.scene) return this;
    const sc = this.scene;
    const c = sc.add.container(this.w / 2 - 14, -this.h / 2 + 4);
    const t = sc.add.text(0, -1, text, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: text.length > 2 ? '24px' : '28px', color: '#FFFFFF' }).setOrigin(0.5);
    const bw = Math.max(48, t.width + 30);
    const g = sc.add.graphics();
    g.fillStyle(0x000000, 0.25).fillRoundedRect(-bw / 2, -20, bw, 48, 24);
    g.fillStyle(0xffffff, 1).fillRoundedRect(-bw / 2 - 4, -28, bw + 8, 56, 28);
    g.fillStyle(COLORS.bad, 1).fillRoundedRect(-bw / 2, -24, bw, 48, 24);
    c.add([g, t]);
    if (text.length > 2) c.x = this.w / 2 - bw / 2 + 14;
    this.add(c);
    this.badge = c;
    sc.tweens.add({ targets: c, scale: 1.14, duration: 560, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    return this;
  }
}

let current = null; // escena del menú activa (gancho de QA __MB.menu())

export default class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  /** `{news: 4 | 3 | 2}` abre la ventana de novedades; `{open: 'play'}` abre «¿A qué jugamos?» */
  init(data = {}) {
    this.startData = data || {};
    this.__modals = 0; // la instancia de escena se reutiliza entre visitas
    this.leaving = false;
    this.tiles = {};
    this.birds = [];
    this.playModal = null;
    this.playButtons = null;
    this.newsOpen = false;
    this.newsModal = null;
    this.chestSpot = null;
    this.par = { x: 0, y: 0 };
  }

  /** Carga perezosa: el fondo del menú y, si lo hay, el fondo alternativo elegido en el Álbum (3.0) */
  preload() {
    try {
      AssetLoader.queue(this, ['bg_menu', Exploration.backgroundKey()].filter(Boolean));
    } catch (e) {
      /* sin fondo: se dibuja el de respaldo */
    }
  }

  create() {
    current = this;
    ensureMenuIcons(this);
    initProgression(this.game); // idempotente (normalmente ya lo hizo Boot)
    const save = SaveManager.get();
    // AUDITORÍA 4.0: aviso sencillo si la partida guardada no se pudo leer (queda una copia: ver SaveManager)
    const lost = SaveManager.takeRecoveryNotice();
    if (lost) {
      const text = lost.kind === 'future' ? 'Es de una versión más nueva del juego. Hemos guardado una copia.' : lost.key ? 'Empezamos una nueva. Hemos guardado una copia de la anterior.' : 'Empezamos una partida nueva.';
      Overlay.notify({ kind: 'toast', title: 'No se pudo leer tu partida guardada', text, icon: 'icon_hint', duration: 7000 }); // la cola de avisos sobrevive a un reinicio del menú
    }

    this.buildBackdrop();
    this.buildLogo();
    this.buildPlayerCard(save);
    this.buildCounters(save);
    this.buildHero();
    this.buildTiles();
    this.buildBirds();
    this.buildChestSpot();
    this.refreshBadges();

    // contadores e indicadores al día si algo cambia con el menú abierto (cofres, logros, misiones…)
    const refresh = () => {
      if (!this.sys.isActive()) return;
      const sv = SaveManager.get();
      this.coinsCounter.setValue(sv.player.coins);
      this.gemsCounter.setValue(Progression.gems);
      this.refreshBadges();
      this.buildChestSpot();
    };
    const evs = ['coins:changed', 'gems:changed', 'xp:changed', 'mission:completed', 'chest:earned', 'chest:granted', 'chest:opened', 'endgame:unlocked'];
    evs.forEach((ev) => EventBus.on(ev, refresh));
    this.events.once('shutdown', () => {
      evs.forEach((ev) => EventBus.off(ev, refresh));
      if (current === this) current = null;
    });

    // el dedo o el ratón: los pájaros miran y, al tocar la pradera, dan un saltito
    this.input.on('pointerdown', (p) => {
      if (this.__modals) return;
      this.lookAt = { x: p.x, y: p.y };
      this.hopBirds(0.6);
    });

    if (this.input.keyboard) {
      this.input.keyboard.on('keydown-ENTER', () => !this.__modals && this.go('WorldMap'));
      this.input.keyboard.on('keydown-ESC', () => this.playModal && this.closePlay());
    }
    Transitions.enter(this);
    AudioManager.playMusic('menu');
    this.startAmbience();

    // Novedades: una sola vez y solo a quien ya jugaba (en pruebas automáticas, solo si se pide)
    const auto = typeof navigator !== 'undefined' && navigator.webdriver && !(typeof window !== 'undefined' && window.__MB_FORCE_NEWS);
    const nf = newsFlags();
    if (this.startData.news) this.time.delayedCall(500, () => this.showNews(Number(this.startData.news) || 4));
    else if (!auto && !nf.v4) {
      if (hasProgress()) this.time.delayedCall(1300, () => this.showNews(4));
      else {
        // partida recién estrenada: no hay "novedades" que contar
        nf.v2 = nf.v2 || Date.now();
        nf.v3 = nf.v3 || Date.now();
        nf.v4 = Date.now();
        SaveManager.save();
      }
    }
    if (this.startData.open === 'play') this.time.delayedCall(450, () => this.openPlay());
  }

  /** Cambia de escena desde el menú (un solo sitio: evita dobles toques durante la transición) */
  go(key, data = {}, opts = {}) {
    if (this.leaving) return;
    this.leaving = true;
    this.events.once('shutdown', () => (this.leaving = false));
    this.time.delayedCall(1500, () => (this.leaving = false)); // por si la transición no llegara a arrancar
    Transitions.go(this, key, data, opts);
  }

  // ---------------------------------------------------------------------------
  // Fondo con capas
  // ---------------------------------------------------------------------------
  buildBackdrop() {
    const key = this.textures.exists('bg_menu') ? 'bg_menu' : 'title_art';
    const bg = this.add.image(GAME_W / 2, GAME_H / 2, key).setDepth(0);
    this.altBg = Exploration.applyBackground(this, bg); // 3.0 (pickups): fondo alternativo elegido en el Álbum
    bg.setScale(Math.max(GAME_W / bg.width, GAME_H / bg.height) * 1.035);
    this.bg = bg;
    this.bgKey = bg.texture.key;
    const own = !this.altBg && key === 'bg_menu'; // las capas del árbol solo tienen sentido con la pradera

    // rayos de sol desde arriba a la derecha
    PlaceholderFactory.ensure(this, 'fx_menu_ray');
    PlaceholderFactory.ensure(this, 'fx_menu_glow');
    [18, 31, 45].forEach((ang, i) => {
      const ray = this.add.image(1370, -80, 'fx_menu_ray').setOrigin(0.5, 0).setAngle(ang).setScale(2, 2.1).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.1).setDepth(1);
      this.tweens.add({ targets: ray, alpha: 0.3, angle: ang + 3, duration: 3600 + i * 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 700 });
    });

    // nubes que cruzan despacio (capa con paralaje)
    this.cloudLayer = this.add.container(0, 0).setDepth(1);
    this.spawnClouds();

    if (own) {
      // destellos en la copa del árbol
      const star = PlaceholderFactory.ensure(this, 'fx4_star');
      const spots = [[325, 208], [433, 142], [542, 250], [633, 158], [716, 275], [392, 300], [508, 92], [250, 308]];
      spots.forEach(([x, y], i) => {
        const s = fitImage(this.add.image(x, y, star), 40).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(2);
        const base = s.scale;
        this.tweens.add({ targets: s, alpha: 0.95, scale: base * 1.5, angle: 60, duration: 700, yoyo: true, repeat: -1, repeatDelay: 1800 + i * 430, delay: 500 + i * 610, ease: 'Sine.easeInOut' });
      });
      // hojas que caen de la copa
      PlaceholderFactory.ensure(this, 'fx_menu_leaf');
      this.leaves = this.add
        .particles(0, 0, 'fx_menu_leaf', {
          x: { min: 235, max: 775 },
          y: { min: 125, max: 415 },
          lifespan: { min: 5200, max: 8200 },
          speedX: { min: -12, max: 55 },
          speedY: { min: 24, max: 62 },
          rotate: { start: 0, end: 320 },
          scale: { min: 0.6, max: 1.05 },
          alpha: { start: 0.95, end: 0, ease: 'Quad.easeIn' },
          frequency: 620,
          quantity: 1,
        })
        .setDepth(3);
    }
    // pétalos que lleva la brisa sobre la pradera
    PlaceholderFactory.ensure(this, 'fx_menu_petal');
    this.petals = this.add
      .particles(0, 0, 'fx_menu_petal', {
        x: { min: -80, max: GAME_W * 0.7 },
        y: { min: 470, max: 690 },
        lifespan: { min: 7000, max: 10000 },
        speedX: { min: 70, max: 150 },
        speedY: { min: -26, max: 22 },
        rotate: { start: 0, end: 420 },
        scale: { min: 0.6, max: 1.1 },
        alpha: { start: 0.85, end: 0, ease: 'Quad.easeIn' },
        frequency: 1100,
        quantity: 1,
      })
      .setDepth(3);

    // velo inferior suave para que la fila de botones se lea bien
    const shade = this.add.graphics().setDepth(3);
    shade.fillGradientStyle(0x10203a, 0x10203a, 0x10203a, 0x10203a, 0, 0, 0.42, 0.42);
    shade.fillRect(0, GAME_H - 280, GAME_W, 280);

    // un pájaro cruza volando de vez en cuando
    this.time.addEvent({ delay: 9000, loop: true, callback: () => this.flyBird() });
    this.time.delayedCall(2200, () => this.flyBird());
  }

  spawnClouds() {
    if (!this.textures.exists('fx_cloud')) return;
    for (let i = 0; i < 4; i++) {
      const c = this.add.image(Phaser.Math.Between(0, GAME_W), Phaser.Math.Between(40, 280), 'fx_cloud');
      c.setScale(Phaser.Math.FloatBetween(0.6, 1.2)).setAlpha(0.7);
      this.cloudLayer.add(c);
      const speed = Phaser.Math.Between(14, 26); // px/s
      const run = () => {
        const dist = GAME_W + 300 - c.x;
        this.tweens.add({
          targets: c,
          x: GAME_W + 300,
          duration: (dist / speed) * 1000,
          onComplete: () => {
            c.x = -300;
            c.y = Phaser.Math.Between(40, 280);
            run();
          },
        });
      };
      run();
    }
  }

  /** Ambiente: píos lejanos y brisa (encima de la música del menú) */
  startAmbience() {
    this.time.addEvent({
      delay: 5200,
      loop: true,
      callback: () => {
        if (this.__modals) return;
        if (Math.random() < 0.7) AudioManager.play('menu_chirp', { soft: true, pitch: Math.random() });
        if (Math.random() < 0.3) AudioManager.play('menu_leaf');
        // y uno de los pájaros da un saltito por su cuenta
        if (this.birds.length && Math.random() < 0.6) this.hopBird(Phaser.Utils.Array.GetRandom(this.birds), 0.5);
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Logotipo
  // ---------------------------------------------------------------------------
  buildLogo() {
    const logo = Theme.title(this, GAME_W / 2, 186, 'MULTIPLICA BIRDS', 104).setDepth(UI);
    logo.setScale(0);
    this.tweens.add({
      targets: logo,
      scale: 1,
      duration: 700,
      ease: 'Back.easeOut',
      delay: 200,
      onComplete: () => this.tweens.add({ targets: logo, y: 177, angle: -1.2, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }),
    });
    this.logo = logo;
    const sub = Theme.text(this, GAME_W / 2, 274, '¡Aprende las tablas a tirachinazos!', { size: 34, style: 'heading', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 8 }).setDepth(UI);
    sub.setAlpha(0);
    this.tweens.add({ targets: sub, alpha: 1, duration: 500, delay: 700 });

    // chapa «4.0»: abre las novedades
    const chip = this.add.container(GAME_W / 2 + 452, 246).setDepth(UI + 1);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.25).fillRoundedRect(-52, -22, 104, 54, 27);
    g.fillStyle(0x5d3a1a, 1).fillRoundedRect(-56, -31, 112, 62, 31);
    g.fillStyle(0x7e57c2, 1).fillRoundedRect(-51, -26, 102, 52, 26);
    g.fillStyle(0xffffff, 0.3).fillRoundedRect(-40, -21, 80, 10, 5);
    const t = this.add.text(0, -1, '4.0', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '34px', color: '#FFE082', stroke: '#3C2A66', strokeThickness: 6 }).setOrigin(0.5);
    chip.add([g, t]);
    chip.setAngle(-8).setScale(0);
    chip.setSize(120, 70).setInteractive({ useHandCursor: true });
    chip.on('pointerdown', (p, lx, ly, ev) => ev && ev.stopPropagation && ev.stopPropagation());
    chip.on('pointerup', () => {
      AudioManager.play('click');
      this.showNews(4);
    });
    this.tweens.add({ targets: chip, scale: 1, duration: 400, delay: 950, ease: 'Back.easeOut', onComplete: () => this.tweens.add({ targets: chip, angle: -3, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }) });
    this.versionChip = chip;
  }

  // ---------------------------------------------------------------------------
  // Tarjeta del jugador (→ Perfil) y contadores
  // ---------------------------------------------------------------------------
  buildPlayerCard(save) {
    const p = save.player;
    const s = safe(() => Profile.summary(), {});
    const name = s.name || (save.settings && save.settings.playerName) || p.name || 'Jugador';
    const level = Math.max(1, p.level || 1);
    const need = xpForLevel(level);
    const frac = Phaser.Math.Clamp((p.xp || 0) / need, 0, 1);
    const x = 76;
    const y = 22;
    const w = 372;
    const h = 92;
    const c = this.add.container(0, 0).setDepth(UI);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.25).fillRoundedRect(x, y + 8, w, h, 46);
    g.fillStyle(COLORS.border, 1).fillRoundedRect(x - 4, y - 4, w + 8, h + 8, 50);
    g.fillStyle(COLORS.panel, 1).fillRoundedRect(x, y, w, h, 46);
    g.fillStyle(0xffffff, 0.5).fillRoundedRect(x + 60, y + 6, w - 110, 8, 4);
    // avatar con su marco
    const ax = x + 14;
    const ay = y + h / 2;
    g.fillStyle(0x000000, 0.25).fillCircle(ax, ay + 6, 58);
    g.fillStyle(COLORS.border, 1).fillCircle(ax, ay, 58);
    g.fillStyle(0x9fd8ff, 1).fillCircle(ax, ay, 51);
    g.fillStyle(0xffffff, 0.35).fillEllipse(ax, ay - 24, 68, 32);
    c.add(g);
    const unlocked = save.birds.unlocked || ['red'];
    const avatarId = unlocked.includes(s.avatar) ? s.avatar : unlocked[0] || 'red';
    const av = safe(() => makeCosmeticPreview(this, ax, ay + 7, avatarId, null, 70), null);
    if (av) c.add(av);
    else {
      const bird = BIRDS.find((b) => b.id === avatarId) || BIRDS[0];
      c.add(fitImage(this.add.image(ax, ay + 2, PlaceholderFactory.ensure(this, bird.texture)), 72));
    }
    this.cardFrame = '';
    if (s.frame) {
      PlaceholderFactory.ensure(this, s.frame);
      if (this.textures.exists(s.frame)) {
        c.add(fitImage(this.add.image(ax, ay, s.frame), 148));
        this.cardFrame = s.frame;
      }
    }
    const nameT = this.add.text(x + 82, y + 8, name, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '30px', color: '#2B2D42' });
    if (nameT.width > 160) nameT.setScale(160 / nameT.width);
    c.add(nameT);
    // insignia de nivel
    const lvl = this.add.graphics();
    lvl.fillStyle(COLORS.primaryDark, 1).fillRoundedRect(x + w - 126, y + 12, 108, 40, 20);
    lvl.fillStyle(COLORS.primary, 1).fillRoundedRect(x + w - 124, y + 12, 104, 36, 18);
    c.add(lvl);
    c.add(this.add.text(x + w - 72, y + 29, `Nivel ${level}`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '24px', color: '#FFFFFF' }).setOrigin(0.5));
    // barra de experiencia
    const bx = x + 82;
    const by = y + 56;
    const bw = w - 104;
    const bh = 26;
    const bar = this.add.graphics();
    bar.fillStyle(0xe8dcc6, 1).fillRoundedRect(bx, by, bw, bh, 10);
    bar.fillStyle(COLORS.gold, 1).fillRoundedRect(bx, by, Math.max(bh, bw * frac), bh, 10);
    bar.fillStyle(0xffffff, 0.4).fillRoundedRect(bx + 6, by + 3, Math.max(0, bw * frac - 12), 5, 3);
    c.add(bar);
    c.add(this.add.text(bx + bw / 2, by + bh / 2, `${p.xp || 0} / ${need} XP`, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '21px', color: '#5D3A1A' }).setOrigin(0.5));
    // título equipado y emblema de rango (agente profile-ranks)
    const tag = safe(() => makeProfileTag(this, x + 142, y + h + 28, { maxWidth: 262 }), null);
    if (tag) c.add(tag);
    this.profileTag = tag;

    // toda la tarjeta lleva al Perfil
    const zone = this.add.zone(x + w / 2 - 26, y + h / 2 + (tag ? 20 : 0), w + 72, h + 24 + (tag ? 44 : 0)).setInteractive({ useHandCursor: true }).setDepth(UI + 1);
    zone.on('pointerdown', (ptr, lx, ly, ev) => ev && ev.stopPropagation && ev.stopPropagation());
    zone.on('pointerover', () => this.tweens.add({ targets: c, y: 4, duration: 120 }));
    zone.on('pointerout', () => this.tweens.add({ targets: c, y: 0, duration: 120 }));
    zone.on('pointerup', () => {
      AudioManager.play('menu_select');
      this.go('Profile', {}, { style: 'iris', color: 0x0b3d66 });
    });
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 400, delay: 250 });
    this.card = c;
    this.cardZone = zone;
    this.cardInfo = { name, level, title: s.title || '', frame: this.cardFrame, avatar: avatarId, x: zone.x, y: zone.y };
  }

  buildCounters(save) {
    this.coinsCounter = makeCounter(this, GAME_W - 252, 62, 'icon_coin', save.player.coins).setDepth(UI);
    this.gemsCounter = makeCounter(this, GAME_W - 456, 62, 'icon_gem', Progression.gems, { width: 170 }).setDepth(UI);
    this.starsCounter = makeCounter(this, GAME_W - 642, 62, 'icon_star', SaveManager.totalStars(), { width: 170 }).setDepth(UI);
    // engranaje: Ajustes (y, dentro, estadísticas para el profesor y novedades)
    this.gearBtn = new Button(this, GAME_W - 82, 62, { width: 112, height: 88, color: 'grey', icon: 'ui_gear', iconSize: 56, onClick: () => this.go('Settings') }).setDepth(UI);
    this.tweens.add({ targets: this.gearBtn.icon, angle: 360, duration: 14000, repeat: -1 });
    [this.coinsCounter, this.gemsCounter, this.starsCounter, this.gearBtn].forEach((o, i) => {
      o.setAlpha(0);
      this.tweens.add({ targets: o, alpha: 1, duration: 350, delay: 300 + i * 60 });
    });
  }

  // ---------------------------------------------------------------------------
  // JUGAR y la fila de botones
  // ---------------------------------------------------------------------------
  buildHero() {
    // resplandor y rayos que giran detrás de JUGAR
    const halo = this.add.container(GAME_W / 2, HERO_Y).setDepth(UI - 1);
    for (let i = 0; i < 10; i++) {
      const r = this.add.image(0, 0, 'fx_menu_ray').setOrigin(0.5, 0).setAngle(i * 36).setScale(0.8, 0.54).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.2);
      halo.add(r);
    }
    halo.add(this.add.image(0, 0, 'fx_menu_glow').setScale(5.6, 3).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5));
    halo.setScale(0);
    this.tweens.add({ targets: halo, scale: 1, duration: 600, delay: 500, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: halo, angle: 360, duration: 36000, repeat: -1 });
    this.heroHalo = halo;

    const hero = new MenuTile(this, GAME_W / 2, HERO_Y, {
      id: 'play',
      label: 'JUGAR',
      w: 480,
      h: 140,
      color: [COLORS.ok, COLORS.okDark],
      icon: 'menu_play',
      iconSize: 206,
      iconX: -158,
      iconY: -30,
      fontSize: 82,
      labelX: 72,
      labelY: -6,
      labelRoom: 296,
      hitExtra: 30,
      onHover: (t) => this.onTileHover(t),
      onClick: () => this.openPlay(),
    }).setDepth(UI);
    hero.setScale(0);
    this.tweens.add({
      targets: hero,
      scale: 1,
      duration: 520,
      delay: 450,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.heroPulse = this.tweens.add({ targets: hero.inner, scale: 1.045, duration: 720, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      },
    });
    this.hero = hero;
    this.tiles.play = hero;
  }

  buildTiles() {
    const unlocked = safe(() => Endgame.isUnlocked(), false);
    this.endgameUnlocked = unlocked;
    const gap = 16;
    const total = TILES.length * TILE_W + (TILES.length - 1) * gap;
    const x0 = GAME_W / 2 - total / 2 + TILE_W / 2;
    TILES.forEach((def, i) => {
      const locked = def.id === 'endgame' && !unlocked;
      const t = new MenuTile(this, x0 + i * (TILE_W + gap), TILE_Y, {
        ...def,
        index: i,
        label: locked ? '???' : def.label,
        icon: locked ? 'icon_menu_mystery' : def.icon,
        iconSize: locked ? 116 : def.id === 'album' ? 144 : 128,
        color: locked ? LOCKED_COLOR : def.color,
        sfx: locked ? 'menu_locked' : undefined,
        onHover: (tile) => this.onTileHover(tile),
        onClick: (tile) => {
          if (locked) return this.mysteryTap(tile);
          const data = def.id === 'custom' ? { back: 'Menu' } : {};
          this.go(def.scene, data, def.trans);
        },
      }).setDepth(UI);
      t.locked = locked;
      t.setAlpha(0);
      t.y += 80;
      this.tweens.add({ targets: t, alpha: 1, y: TILE_Y, duration: 420, delay: 650 + i * 85, ease: 'Back.easeOut' });
      this.tiles[def.id] = t;
    });
    // de vez en cuando, un brillo recorre la fila
    this.time.addEvent({
      delay: 6500,
      loop: true,
      callback: () => {
        if (this.__modals) return;
        this.hero.shine();
        TILES.forEach((def, i) => this.time.delayedCall(140 + i * 110, () => this.tiles[def.id] && this.tiles[def.id].active && this.tiles[def.id].shine()));
      },
    });
  }

  /** Botón de misterio: todavía cerrado, sin contar qué esconde */
  mysteryTap(tile) {
    this.tweens.add({ targets: tile, x: tile.x + 10, duration: 50, yoyo: true, repeat: 3 });
    Toast.show(this, 'Un misterio te espera… ¡Termina la aventura para descubrirlo!', { color: 0x4d4868, icon: 'icon_menu_mystery', size: 30, y: 618 });
  }

  onTileHover(tile) {
    this.lookAt = { x: tile.x, y: tile.y };
    this.hopBirds(0.8);
  }

  /** Globos de los botones: lo que hay por cobrar o por ver */
  refreshBadges() {
    const t = this.tiles;
    if (!t.album) return;
    const missions = safe(() => DailyMissions.claimableCount(), 0);
    const album = safe(() => {
      AlbumCatalog.invalidate();
      return AlbumCatalog.claimable();
    }, 0);
    const profileNew = safe(() => !!(Ranks.pendingCelebration() || (Profile.pendingLevelUp && Profile.pendingLevelUp())), false);
    const endgameNew = this.endgameUnlocked && safe(() => Endgame.introPending(), false);
    const mapNews = safe(() => pendingMapReveals().length, 0);
    t.achievements.setBadge(missions ? Math.min(missions, 99) : '');
    t.album.setBadge(album ? Math.min(album, 99) : '');
    t.profile.setBadge(profileNew ? '¡Nuevo!' : '');
    t.endgame.setBadge(endgameNew ? '¡Nuevo!' : '');
    t.play.setBadge(mapNews ? '¡Nuevo!' : '');
    this.badges = { missions, album, profile: profileNew, endgame: !!endgameNew, map: mapNews, chests: safe(() => Chests.count(), 0) };
  }

  // ---------------------------------------------------------------------------
  // Pájaros de la pradera
  // ---------------------------------------------------------------------------
  buildBirds() {
    const save = SaveManager.get();
    const unlocked = (save.birds.unlocked || ['red']).filter((id) => BIRDS.some((b) => b.id === id));
    const s = safe(() => Profile.summary(), {});
    const order = [];
    const push = (id) => id && unlocked.includes(id) && !order.includes(id) && order.push(id);
    push(s.avatar);
    (s.favorites || []).forEach(push);
    [...unlocked].reverse().forEach(push);
    if (!order.length) order.push('red');
    const chests = safe(() => Chests.count(), 0);
    const spots = [
      { x: 196, y: 590, size: 128 },
      { x: 1410, y: 592, size: 122 },
      { x: 366, y: 622, size: 98 },
    ];
    if (!chests) spots.push({ x: 1226, y: 618, size: 96 });
    spots.slice(0, order.length).forEach((sp, i) => {
      const id = order[i];
      const sh = this.add.ellipse(sp.x, sp.y + sp.size * 0.47, sp.size * 0.8, sp.size * 0.16, 0x000000, 0.22).setDepth(4);
      const c = safe(() => makeCosmeticPreview(this, sp.x, sp.y, id, null, sp.size), null);
      if (!c) {
        sh.destroy();
        return;
      }
      c.setDepth(5);
      const b = { id, c, sh, x: sp.x, y: sp.y, size: sp.size, face: 1, hopping: false };
      c.setSize(sp.size * 1.1, sp.size * 1.1);
      c.setInteractive({ useHandCursor: true });
      c.on('pointerdown', (p, lx, ly, ev) => {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        this.pokeBird(b);
      });
      // entrada: caen del cielo con un rebote
      c.y = -160;
      c.setAlpha(0);
      this.tweens.add({ targets: c, y: sp.y, alpha: 1, duration: 620, delay: 500 + i * 160, ease: 'Bounce.easeOut' });
      sh.setScale(0);
      this.tweens.add({ targets: sh, scale: 1, duration: 300, delay: 900 + i * 160 });
      this.birds.push(b);
    });
  }

  hopBirds(power = 1) {
    this.birds.forEach((b, i) => this.time.delayedCall(i * 70, () => this.hopBird(b, power)));
  }

  hopBird(b, power = 1) {
    if (!b || b.hopping || !b.c.active || b.c.alpha < 1) return;
    b.hopping = true;
    const up = b.size * 0.34 * power;
    this.tweens.add({
      targets: b.c,
      y: b.y - up,
      duration: 170 + 60 * power,
      yoyo: true,
      ease: 'Quad.easeOut',
      onComplete: () => {
        b.hopping = false;
        if (b.c.active) b.c.y = b.y;
      },
    });
    this.tweens.add({ targets: b.sh, scale: 0.7, duration: 170 + 60 * power, yoyo: true });
  }

  /** Tocar a un pájaro: salta alto, pía y suelta estrellitas */
  pokeBird(b) {
    AudioManager.unlock();
    AudioManager.play('menu_chirp', { pitch: (BIRDS.findIndex((x) => x.id === b.id) % 6) / 6 });
    AudioManager.play('menu_hop');
    b.pokes = (b.pokes || 0) + 1;
    this.hopBird(b, 1.5);
    const star = PlaceholderFactory.ensure(this, 'fx4_star');
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i - 2.5) * 0.42;
      const s = fitImage(this.add.image(b.x, b.y - b.size * 0.3, star), 34).setDepth(6);
      const base = s.scale;
      s.setScale(base * 0.4);
      this.tweens.add({ targets: s, x: b.x + Math.cos(a) * 120, y: b.y - b.size * 0.3 + Math.sin(a) * 120, scale: base, angle: 180, alpha: { from: 1, to: 0 }, duration: 620, ease: 'Quad.easeOut', onComplete: () => s.destroy() });
    }
  }

  /** Un pájaro del jugador cruza el cielo aleteando, con lo que lleva puesto */
  flyBird() {
    if (this.flyer && this.flyer.active) return;
    const unlocked = (SaveManager.get().birds.unlocked || ['red']).filter((id) => BIRDS.some((b) => b.id === id));
    const id = Phaser.Utils.Array.GetRandom(unlocked.length ? unlocked : ['red']);
    const ltr = Math.random() < 0.5;
    const y = Phaser.Math.Between(300, 350);
    const c = safe(() => makeCosmeticPreview(this, ltr ? -90 : GAME_W + 90, y, id, null, Phaser.Math.Between(58, 74)), null);
    if (!c) return;
    c.flying = true;
    c.setDepth(4);
    c.scaleX = ltr ? 1 : -1;
    this.flyer = c;
    this.tweens.add({ targets: c, scaleY: 0.86, duration: 170, yoyo: true, repeat: -1 });
    this.tweens.add({ targets: c, y: y - 40, duration: 950, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.tweens.add({
      targets: c,
      x: ltr ? GAME_W + 110 : -110,
      duration: Phaser.Math.Between(6500, 9000),
      onComplete: () => {
        this.tweens.killTweensOf(c);
        c.destroy();
        if (this.flyer === c) this.flyer = null;
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Cofre de la pradera: cofres por abrir
  // ---------------------------------------------------------------------------
  buildChestSpot() {
    const n = safe(() => Chests.count(), 0);
    const tier = n ? safe(() => Chests.best(), 'wood') || 'wood' : null;
    if (this.chestSpot && this.chestSpot.active && this.chestSpot.count === n && this.chestSpot.tier === tier) return;
    if (this.chestSpot) {
      this.chestSpot.destroy();
      this.chestSpot = null;
    }
    if (!n) return;
    const x = 1222;
    const y = 596;
    const c = this.add.container(x, y).setDepth(5);
    c.count = n;
    c.tier = tier;
    c.add(this.add.ellipse(0, 44, 128, 26, 0x000000, 0.25));
    const glow = this.add.image(0, 0, PlaceholderFactory.ensure(this, 'fx_menu_glow')).setScale(2).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.55);
    c.add(glow);
    this.tweens.add({ targets: glow, alpha: 0.9, scale: 2.35, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const key = PlaceholderFactory.ensure(this, `chest_${tier}_closed`);
    const img = fitImage(this.add.image(0, 0, key), 118);
    c.add(img);
    // globo con cuántos hay
    const bub = this.add.container(50, -44);
    const g = this.add.graphics();
    g.fillStyle(0xffffff, 1).fillCircle(0, 0, 28);
    g.fillStyle(COLORS.bad, 1).fillCircle(0, 0, 24);
    bub.add([g, this.add.text(0, -1, String(Math.min(n, 99)), { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '28px', color: '#FFFFFF' }).setOrigin(0.5)]);
    c.add(bub);
    // rótulo
    const lt = this.add.text(0, 70, n === 1 ? '¡Abre tu cofre!' : '¡Abre tus cofres!', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '24px', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 7 }).setOrigin(0.5);
    c.add(lt);
    // el cofre da saltitos para llamar la atención
    this.tweens.add({ targets: img, y: -16, angle: { from: -5, to: 5 }, duration: 260, yoyo: true, repeat: 1, repeatDelay: 0, loop: -1, loopDelay: 1700, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: bub, scale: 1.15, duration: 560, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    c.setSize(170, 170);
    c.setInteractive({ useHandCursor: true });
    c.on('pointerdown', (p, lx, ly, ev) => ev && ev.stopPropagation && ev.stopPropagation());
    c.on('pointerover', () => this.tweens.add({ targets: c, scale: 1.1, duration: 120 }));
    c.on('pointerout', () => this.tweens.add({ targets: c, scale: 1, duration: 120 }));
    c.on('pointerup', () => {
      AudioManager.play('menu_select');
      this.go('ChestOpen', { tier, back: 'Menu' }, { style: 'curtain', color: 0x6b3d08 });
    });
    this.chestSpot = c;
  }

  // ---------------------------------------------------------------------------
  // «¿A qué jugamos?»: los modos de juego que antes tenían botón propio
  // ---------------------------------------------------------------------------
  openPlay() {
    if (this.playModal || this.leaving) return null;
    ensureChallengeArt(this);
    AudioManager.play('menu_open');
    const cont = continueTarget();
    const m = Modal.open(this, { w: 1220, h: 600, title: '¿A qué jugamos?', ribbonColor: COLORS.ok, onClose: () => ((this.playModal = null), (this.playButtons = null)) });
    const { panel } = m;
    this.playModal = m;
    // tocar fuera de la ventana la cierra
    m.shade.on('pointerup', () => this.closePlay());
    const btns = {};
    const sub = (x, y, text) => panel.add(this.add.text(x, y, text, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '24px', color: '#7a5a3a' }).setOrigin(0.5));
    const leave = (key, data, opts) => m.close(() => this.go(key, data, opts));
    const mapNews = safe(() => pendingMapReveals().length, 0);

    // fila 1: la aventura
    const wide = cont ? 540 : 720;
    btns.map = new Button(this, cont ? -290 : 0, -150, { text: 'Aventura', width: wide, height: 146, color: 'ok', icon: 'menu_play', iconSize: 126, fontSize: 58, onClick: () => leave('WorldMap') });
    panel.add(btns.map);
    sub(btns.map.x, -52, mapNews ? '¡Hay algo nuevo en el mapa!' : `Mapa de mundos · ${SaveManager.totalStars()} estrellas`);
    if (cont) {
      const id = levelId(cont.worldId, cont.levelIndex);
      const w = WORLDS.find((x) => x.id === cont.worldId);
      btns.continue = new Button(this, 290, -150, { text: `Continuar ${id}`, width: 540, height: 146, color: 'blue', drawIcon: 'next', fontSize: 48, onClick: () => leave('Game', { worldId: cont.worldId, levelIndex: cont.levelIndex, mode: 'campaign' }) });
      panel.add(btns.continue);
      sub(290, -52, w ? w.name : 'Sigue donde lo dejaste');
    }
    // fila 2: más formas de jugar
    const mc = safe(() => medalCounts(), { any: 0 });
    const missions = safe(() => DailyMissions.claimableCount(), 0);
    PlaceholderFactory.ensure(this, 'icon_medal');
    const row = [
      ['challenges', 'Desafíos', [0xff7043, 0xc63f17], 'icon_challenge', `Medallas: ${mc.any}/${CHALLENGES.length}`, () => {
        newsFlags().challenges = Date.now();
        SaveManager.save();
        leave('Challenges');
      }],
      ['training', 'Entrenar', 'teal', 'icon_bolt', 'Practica las tablas que quieras', () => leave('Training')],
      ['missions', 'Misiones', 'pink', 'icon_medal', missions ? `¡${missions} ${missions === 1 ? 'premio' : 'premios'} por recoger!` : 'Retos de hoy y de la semana', () => leave('Achievements', { tab: 'missions' })],
    ];
    row.forEach(([id, text, color, icon, note, onClick], i) => {
      const x = (i - 1) * 388;
      btns[id] = new Button(this, x, 70, { text, width: 366, height: 112, color, icon, iconSize: 78, fontSize: 40, onClick });
      panel.add(btns[id]);
      sub(x, 150, note);
    });
    btns.close = new Button(this, 0, 230, { text: 'Volver', width: 250, height: 74, color: 'grey', drawIcon: 'back', fontSize: 30, onClick: () => this.closePlay() });
    panel.add(btns.close);
    Object.values(btns).forEach((b, i) => {
      b.setScale(0.7).setAlpha(0);
      this.tweens.add({ targets: b, scale: 1, alpha: 1, duration: 260, delay: 120 + i * 60, ease: 'Back.easeOut' });
    });
    this.playButtons = btns;
    return m;
  }

  closePlay() {
    if (this.playModal) this.playModal.close();
  }

  // ---------------------------------------------------------------------------
  // Novedades
  // ---------------------------------------------------------------------------
  /** Ventana de novedades: por defecto las de la 4.0; `3` y `2` enseñan las de versiones anteriores */
  showNews(version = 4) {
    if (this.newsOpen) return null;
    if (this.playModal) this.closePlay();
    this.newsOpen = true;
    const nf = newsFlags();
    if (!nf.v2) nf.v2 = Date.now();
    if (version >= 3 && !nf.v3) nf.v3 = Date.now();
    if (version >= 4) nf.v4 = Date.now();
    SaveManager.save();
    const ribbon = version >= 4 ? 0x3c8dde : version >= 3 ? 0x7e57c2 : COLORS.gold;
    const m = Modal.open(this, { w: 1240, h: 640, title: `¡Novedades ${version >= 4 ? '4.0' : version >= 3 ? '3.0' : '2.0'}!`, ribbonColor: ribbon, onClose: () => ((this.newsOpen = false), (this.newsModal = null)) });
    const { panel } = m;
    const nNew = ACHIEVEMENTS.filter((a) => a.v2).length;
    const nNew3 = ACHIEVEMENTS.filter((a) => a.v3).length;
    const newWorlds = WORLDS.filter((w) => w.id > 6);
    const feats =
      version >= 4
        ? [
            ['menu_endgame', 'Una aventura legendaria', 'Cuando termines la aventura, un portal misterioso se abrirá. ¿Qué habrá al otro lado?'],
            ['menu_album', 'Álbum nuevo', 'Pájaros, enemigos, jefes y mundos en fichas ilustradas. ¡Complétalo y gana premios!'],
            ['menu_custom', 'Vestidor', 'Más de 60 sombreros, gafas, capas, aspectos y estelas para combinar a tu gusto.'],
            ['chest_gold_closed', 'Cofres sorpresa', 'Cinco tipos de cofre llenos de premios. ¡Se ganan jugando!'],
            ['menu_shop', 'Tienda renovada', 'Ofertas que cambian, vista previa de todo y objetos de cada mundo.'],
            ['menu_profile', 'Tu perfil', 'Sube de nivel y consigue títulos, marcos y rangos para tu tarjeta.'],
          ]
        : version >= 3
          ? [
              ['icon_secret_level', 'Niveles secretos', `${SECRET_LEVELS.length} niveles escondidos: tesoros, desafíos, oleadas… ¡Explora para encontrarlos!`],
              ['map_mountain_open', 'Mapa con rutas secretas', 'Montañas que se abren, islas ocultas, portales y atajos entre mundos.'],
              ['enemy_chameleon', '14 enemigos nuevos', 'Topos, camaleones, magos con portales, dragoncitos… ¡y encuentros sorpresa!'],
              ['prop_floatrock', 'Escenarios nuevos', 'Cascadas, cuevas de cristal, minas, pantanos… y niveles con trampas, escudos y fases.'],
              ['icon_event', 'Sorpresas', 'Tormentas, meteoritos, cofres que caen del cielo y refuerzos inesperados.'],
              ['obj_artifact', 'Objetos y recompensas', `Llaves, gemas, reliquias y el Sello del Fénix. ¡Y ${nNew3} logros nuevos!`],
            ]
          : [
              ['bird_ice', '5 pájaros nuevos', 'Escarcha, Chispa, Sombra, Órbita y Cometa, ¡cada uno con su poder!'],
              [newWorlds[0] ? newWorlds[0].bg : 'bg_world7', `${newWorlds.length} mundos nuevos`, newWorlds.map((w) => w.name).join(' y ') || 'Nuevas aventuras'],
              ['boss_golem', 'Jefes nuevos', 'Gólem, Reina de Hielo, Dragón de Lava… ¡con ataques especiales!'],
              ['icon_challenge', 'Desafíos especiales', 'Contrarreloj, Precisión, Supervivencia… ¡gana medallas!'],
              ['hat_crown', 'Sombreros y estelas', 'Viste a tus pájaros con sombreros, accesorios y efectos.'],
              ['icon_medal', 'Misiones semanales', `Grandes retos cada semana y ${nNew} logros nuevos.`],
            ];
    const cols = 3;
    const cw = 380;
    const rh = 210;
    feats.forEach(([icon, title, text], i) => {
      const x = ((i % cols) - 1) * cw;
      const y = -170 + Math.floor(i / cols) * rh;
      const c = this.add.container(x, y);
      const g = this.add.graphics();
      g.fillStyle(0xffffff, 0.7).fillRoundedRect(-cw / 2 + 12, -88, cw - 24, rh - 22, 24);
      g.lineStyle(4, 0xe8c98a, 1).strokeRoundedRect(-cw / 2 + 12, -88, cw - 24, rh - 22, 24);
      g.fillStyle(0xfff0c2, 1).fillCircle(-cw / 2 + 80, -12, 56);
      g.lineStyle(5, COLORS.border, 0.8).strokeCircle(-cw / 2 + 80, -12, 56);
      c.add(g);
      PlaceholderFactory.ensure(this, icon);
      if (this.textures.exists(icon)) {
        let im;
        if (icon.startsWith('bg_')) {
          // miniatura redonda del fondo del mundo
          const k = makeRoundedThumb(this, `news_thumb_${icon}`, icon, 104, 104, { radius: 52 });
          im = this.add.image(-cw / 2 + 80, -12, k || icon);
          if (!k) fitImage(im, 104);
        } else im = fitImage(this.add.image(-cw / 2 + 80, -12, icon), 92);
        c.add(im);
        this.tweens.add({ targets: im, angle: { from: -5, to: 5 }, duration: 1100 + i * 90, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      const t = this.add.text(-cw / 2 + 146, -54, title, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '26px', color: '#C25E00', wordWrap: { width: cw - 170, useAdvancedWrap: true }, lineSpacing: -6 }).setOrigin(0, 0);
      c.add(t);
      const d = this.add
        .text(-cw / 2 + 146, -54 + t.height + 6, text, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '19px', color: '#5D3A1A', wordWrap: { width: cw - 172, useAdvancedWrap: true }, lineSpacing: -3 })
        .setOrigin(0, 0);
      for (let fs = 18; d.y + d.height > 96 && fs >= 15; fs--) d.setFontSize(fs);
      c.add(d);
      c.setScale(0.8).setAlpha(0);
      this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 300, delay: 150 + i * 90, ease: 'Back.easeOut' });
      panel.add(c);
    });
    const ok = (x, w) => new Button(this, x, 240, { text: '¡A jugar!', width: w, height: 92, color: 'ok', drawIcon: 'play', fontSize: 34, onClick: () => m.close() });
    if (version >= 4) {
      const b1 = ok(-390, 300);
      const go = new Button(this, 0, 240, { text: 'Ver el álbum', width: 400, height: 92, color: 'purple', icon: 'menu_album', iconSize: 66, fontSize: 32, onClick: () => m.close(() => this.go('Album', {}, { style: 'curtain', color: 0x4a2c14 })) });
      const old = new Button(this, 390, 240, { text: 'Novedades 3.0', width: 320, height: 92, color: 'gold', icon: 'icon_star', iconSize: 52, fontSize: 28, onClick: () => m.close(() => this.showNews(3)) });
      panel.add([b1, go, old]);
      this.newsButtons = { ok: b1, go, old };
    } else if (version >= 3) {
      const b1 = ok(-380, 300);
      const go = new Button(this, 0, 240, { text: 'Ver exploración', width: 400, height: 92, color: 'teal', icon: 'icon_badge_gold', iconSize: 58, fontSize: 30, onClick: () => m.close(() => this.go('Collection', { tab: 'discoveries', section: 'resumen' })) });
      const old = new Button(this, 390, 240, { text: 'Novedades 2.0', width: 320, height: 92, color: 'gold', icon: 'icon_star', iconSize: 52, fontSize: 28, onClick: () => m.close(() => this.showNews(2)) });
      panel.add([b1, go, old]);
      this.newsButtons = { ok: b1, go, old };
    } else {
      const go = new Button(this, 210, 240, { text: 'Ver desafíos', width: 340, height: 92, color: [0xff7043, 0xc63f17], icon: 'icon_challenge', iconSize: 60, fontSize: 32, onClick: () => m.close(() => this.go('Challenges')) });
      const b1 = ok(-210, 340);
      panel.add([go, b1]);
      this.newsButtons = { ok: b1, go };
    }
    this.newsVersion = version;
    AudioManager.play('victory');
    this.newsModal = m;
    return m;
  }

  // ---------------------------------------------------------------------------
  // Cada fotograma: paralaje del fondo y pájaros que miran al cursor
  // ---------------------------------------------------------------------------
  update(time, delta) {
    const p = this.input.activePointer;
    // en táctil no hay cursor: se usa el último toque (o el botón señalado)
    const mouse = p && !p.wasTouch && (p.x || p.y);
    const target = mouse ? { x: p.x, y: p.y } : this.lookAt || { x: GAME_W / 2, y: HERO_Y };
    const k = Math.min(1, delta / 260);
    this.par.x += ((target.x / GAME_W) * 2 - 1 - this.par.x) * k;
    this.par.y += ((target.y / GAME_H) * 2 - 1 - this.par.y) * k;
    if (this.bg) this.bg.setPosition(GAME_W / 2 - this.par.x * 14, GAME_H / 2 - this.par.y * 8);
    if (this.cloudLayer) this.cloudLayer.x = -this.par.x * 26;
    for (const b of this.birds) {
      if (!b.c.active) continue;
      const want = target.x >= b.x ? 1 : -1;
      if (want !== b.face) {
        b.face = want;
        this.tweens.add({ targets: b.c, scaleX: want, duration: 180, ease: 'Quad.easeOut' });
      }
      const tilt = Phaser.Math.Clamp(((target.y - b.y) / 520) * 14, -13, 13) * b.face;
      b.c.angle += (tilt - b.c.angle) * Math.min(1, delta / 180);
    }
  }

  // ---------------------------------------------------------------------------
  // QA
  // ---------------------------------------------------------------------------
  menuState() {
    const tiles = {};
    for (const [id, t] of Object.entries(this.tiles)) tiles[id] = { x: Math.round(t.x), y: Math.round(t.y), label: t.label.text, locked: !!t.locked, badge: t.badgeText || '', icon: t.icon.texture.key };
    return {
      tiles,
      order: ['play', ...TILES.map((t) => t.id)],
      endgameUnlocked: !!this.endgameUnlocked,
      badges: this.badges,
      card: this.cardInfo,
      gear: { x: this.gearBtn.x, y: this.gearBtn.y },
      chest: this.chestSpot ? { x: this.chestSpot.x, y: this.chestSpot.y, count: this.chestSpot.count, tier: this.chestSpot.tier } : null,
      birds: this.birds.map((b) => ({ id: b.id, x: b.x, y: Math.round(b.c.y), baseY: b.y, face: b.face, angle: Math.round(b.c.angle), pokes: b.pokes || 0, equipped: b.c.visibleEquipped || b.c.equipped || null })),
      flyer: !!(this.flyer && this.flyer.active),
      bg: this.bgKey,
      playOpen: !!this.playModal,
      play: this.playButtons ? Object.fromEntries(Object.entries(this.playButtons).map(([id, b]) => [id, { x: Math.round(GAME_W / 2 + b.x), y: Math.round(GAME_H / 2 + 30 + b.y), text: b.label ? b.label.text : '' }])) : null,
      newsOpen: !!this.newsOpen,
      newsVersion: this.newsOpen ? this.newsVersion : null,
      newsSeen: { ...newsFlags() },
      modals: this.__modals || 0,
    };
  }
}

EventBus.on('qa:ready', (MB) => {
  Object.assign(MB, {
    /** Estado del menú principal (null si no está abierto) */
    menu() {
      return current && current.sys.isActive() ? current.menuState() : null;
    },
  });
});
