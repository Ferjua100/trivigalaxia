// MAPA DE AVENTURA (3.0, agente "map"). Conserva todo lo del mapa 2.0 —los 8 mundos como islas-tarjeta
// ilustradas unidas por el camino principal, candado y estrellas necesarias, jefe derrotado, pájaro
// marcador, ambiente de los mundos 7 y 8, toque → LevelSelect {worldId}— y añade:
//   · PUNTOS SECRETOS: un punto por cada nivel secreto de data/levels/secret (montañas que se abren, islas
//     ocultas, portales, cuevas, castillos entre nubes, puertas misteriosas, pasadizos). Un secreto oculto
//     NO se ve; con una pista comprada aparece una nube con un brillo. Descubierto → se puede tocar: ficha
//     del nivel y «¡Jugar!».
//   · RUTAS SECUNDARIAS: senderos del mundo a sus secretos y ATAJOS entre mundos (data/map.js MAP_ROUTES)
//     que aparecen al explorar y sirven para viajar de un toque.
//   · ANIMACIÓN DE DESCUBRIMIENTO: la primera vez que se entra al mapa tras descubrir algo, la cámara va
//     hasta el sitio y se reproduce su animación con sonido (cola: ui/MapProgress.pendingMapReveals(),
//     guardada en save.exploration.mapSeen). Después se abre la pantalla 'Discovery' del nivel.
//   · INDICADORES: mundo pendiente (banderín), completado (jefe + marca verde), tres estrellas en todo
//     (marco y estrella de oro); secreto oculto («?»), descubierto, superado y perfecto. Botón «Leyenda».
// Se desplaza en horizontal arrastrando con inercia (ratón o dedo), con la rueda, las flechas o el teclado.
// QA: scene.mapState(), scene.tapNode(id), scene.tapRoute(id).
import { GAME_W, GAME_H, COLORS, FONTS, DEPTHS } from '../config/constants.js';
import SaveManager from '../core/SaveManager.js';
import AudioManager from '../core/AudioManager.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import { WORLDS } from '../data/worlds.js';
import { BIRDS } from '../data/birds.js';
import { MAP_LAYOUT as L, SECRET_KINDS, SLOT_ORDER, MAP_ROUTES, WORLD_DECOR, SLOT_DECOR, secretKind, secretSlot, slotPos, slotKey } from '../data/map.js';
import Theme from '../ui/Theme.js';
import Button from '../ui/Button.js';
import Toast from '../ui/Toast.js';
import Modal from '../ui/Modal.js';
import Transitions from '../ui/Transitions.js';
import TopBar, { fitImage } from '../ui/TopBar.js';
import DragScroll from '../ui/DragScroll.js';
import { makeRoundedThumb } from '../ui/Thumbs.js';
import {
  isWorldUnlocked,
  isWorldComplete,
  worldStars,
  worldMaxStars,
  currentWorldId,
  worldState,
  secretState,
  worldSecretSummary,
  isRouteOpen,
  routeProgress,
  pendingMapReveals,
  markMapSeen,
} from '../ui/MapProgress.js';
import { LEVELS_BY_WORLD, getFinalLevelIndex, launchDataFor, SECRET_BY_WORLD, SECRET_TYPES } from '../data/levels/index.js';
import { bossTextureForLevel } from '../entities/bosses/index.js';
import SecretLevels from '../progression/SecretLevels.js';
import { extendMap, buildMapExtras } from '../ui/EndgameMapExtras.js'; // 4.0 (endgame-hub): portal legendario y Diario del explorador

const STEP = L.step;
const START_X = L.startX;
const CARD_W = L.cardW;
const CARD_H = L.cardH;
const BASE_Y = L.baseY;
const NODE = L.nodeSize;
const PURPLE = 0x7e57c2;
const D = { lane: -30, path: -20, trail: -18, decor: -10, node: 5, marker: 10, fx: 20 };
const FOUND = { discovered: 1, completed: 1, perfect: 1 };

export default class WorldMapScene extends Phaser.Scene {
  constructor() {
    super('WorldMap');
  }

  init(data) {
    this.focusWorld = data && data.worldId ? Number(data.worldId) : null;
  }

  create() {
    const save = SaveManager.get();
    this.contentW = START_X * 2 + STEP * (WORLDS.length - 1);
    extendMap(this); // 4.0 (endgame-hub): sitio para el portal legendario (solo con el endgame abierto)
    this.cards = [];
    this.nodes = [];
    this.routes = [];
    this.busy = false;
    this.alive = true;
    this.revealed = [];
    this.setSpeed(1);
    this.events.once('shutdown', () => {
      this.alive = false;
      this.setSpeed(1);
    });

    // posiciones de cada mundo (zigzag suave) y reparto de casillas
    this.points = WORLDS.map((w, i) => new Phaser.Math.Vector2(START_X + i * STEP, BASE_Y + (i % 2 === 0 ? L.wave : -L.wave)));
    this.curWorld = currentWorldId();
    this.queue = pendingMapReveals();
    const waiting = new Set(this.queue.map((q) => q.key));
    this.layoutMap(waiting);

    // Con animaciones pendientes, la pantalla 'Discovery' automática de la fundación espera a que acaben
    // (la abre este mapa al final de la cola). Se restaura justo después del evento 'create'.
    if (this.queue.some((q) => q.type === 'secret') && SecretLevels.autoDiscoveryScreen) {
      SecretLevels.autoDiscoveryScreen = false;
      this.events.once('create', () => {
        SecretLevels.autoDiscoveryScreen = true;
      });
    }

    this.drawBackdrop();
    this.drawRealmMoods();
    this.drawPath();
    this.drawDecor();
    this.routes.forEach((r) => this.buildRoute(r));
    WORLDS.forEach((w, i) => this.makeCard(w, i));
    this.nodes.forEach((n) => this.buildNode(n));
    this.makeMarker();
    buildMapExtras(this); // 4.0 (endgame-hub): portal al mapa del endgame + botón «Diario» (exploración y secretos)

    // UI fija
    new TopBar(this, { title: 'Mapa del mundo', back: 'Menu', stars: SaveManager.totalStars(), coins: save.player.coins });
    this.scroller = new DragScroll(this, { axis: 'x', min: 0, max: this.contentW - GAME_W, onScroll: () => (this.updateArrows(), this.hideHelp()) });
    this.makeArrows();
    this.legendBtn = new Button(this, 300, 66, { text: 'Leyenda', width: 236, height: 80, color: 'purple', icon: this.tex('icon_route'), iconSize: 50, fontSize: 30, onClick: () => !this.busy && this.showLegend() }).setDepth(DEPTHS.hud);
    const hint = Theme.text(this, GAME_W / 2, GAME_H - 30, 'Desliza para explorar el mapa  ·  Toca un mundo para jugar', { size: 26, color: '#FFFFFF', stroke: '#1b2a49', strokeThickness: 6 });
    hint.setScrollFactor(0).setDepth(DEPTHS.hud);
    // sobre una placa oscura (los atajos y rótulos de la franja inferior pasan por debajo sin mezclarse con
    // el texto) y se retira a los pocos segundos o en cuanto el jugador desliza el mapa
    const plate = this.add.graphics().setScrollFactor(0).setDepth(DEPTHS.hud - 0.1);
    plate.fillStyle(0x1b2a49, 0.82).fillRoundedRect(GAME_W / 2 - hint.width / 2 - 28, GAME_H - 54, hint.width + 56, 48, 24);
    this.helpHint = [plate, hint];
    this.helpGone = false;
    this.helpPos0 = null;
    this.helpTween = this.tweens.add({ targets: this.helpHint, alpha: 0, delay: 3500, duration: 900 });

    // centrar la vista en el mundo actual (o el pedido)
    const fw = Phaser.Math.Clamp(this.focusWorld || this.curWorld, 1, WORLDS.length);
    this.homeX = this.points[fw - 1].x - GAME_W / 2;
    this.scroller.scrollTo(this.homeX, true);
    this.helpPos0 = this.scroller.pos; // posición de partida (la ayuda inferior se retira al deslizar desde aquí)
    this.updateArrows();

    if (this.input.keyboard) {
      this.input.keyboard.on('keydown-RIGHT', () => !this.busy && this.scroller.scrollTo(this.scroller.pos + STEP));
      this.input.keyboard.on('keydown-LEFT', () => !this.busy && this.scroller.scrollTo(this.scroller.pos - STEP));
    }
    // un toque durante una animación de descubrimiento la acelera
    this.input.on('pointerdown', () => this.busy && this.setSpeed(3.5));
    Transitions.enter(this);
    AudioManager.playMusic('menu');

    if (this.queue.length) this.time.delayedCall(650, () => this.playQueue());
  }

  // ---------------------------------------------------------------------------
  // Utilidades
  // ---------------------------------------------------------------------------
  /** Clave de textura garantizada (arte instalado o respaldo procedural) */
  tex(key) {
    return this.textures.exists(key) ? key : PlaceholderFactory.ensure(this, key) || key;
  }

  img(key, size, x = 0, y = 0) {
    return fitImage(this.add.image(x, y, this.tex(key)), size);
  }

  setSpeed(v) {
    this.tweens.timeScale = v;
    this.time.timeScale = v;
  }

  wait(ms) {
    return new Promise((res) => this.time.delayedCall(ms, res));
  }

  /** Tween como promesa */
  tw(cfg) {
    return new Promise((res) => this.tweens.add({ ...cfg, onComplete: res }));
  }

  /** Lleva la cámara a centrar x (mundo) */
  panTo(x, ms = 650) {
    const cam = this.cameras.main;
    const target = Phaser.Math.Clamp(x - GAME_W / 2, this.scroller.min, this.scroller.max);
    this.scroller.target = null;
    this.scroller.vel = 0;
    if (Math.abs(cam.scrollX - target) < 8) return Promise.resolve();
    return this.tw({ targets: cam, scrollX: target, duration: ms, ease: 'Sine.easeInOut', onUpdate: () => this.updateArrows() });
  }

  // ---------------------------------------------------------------------------
  // Reparto: puntos secretos, atajos y decorado en las casillas del mapa
  // ---------------------------------------------------------------------------
  layoutMap(waiting) {
    const used = {};
    const hints = (SaveManager.get().exploration || {}).hints || {};
    // 1) atajos: ocupan las casillas a medio camino (siempre reservadas, estén abiertos o no)
    const lanes = { top: [], bottom: [] };
    MAP_ROUTES.forEach((def) => {
      const ia = def.from - 1;
      const ib = def.to - 1;
      if (!this.points[ia] || !this.points[ib]) return;
      const band = def.lane === 'top' ? 'U' : 'D';
      const a = slotPos(this.points[ia].x, `${band}>`);
      const b = slotPos(this.points[ib].x, `${band}<`);
      used[slotKey(ia, `${band}>`)] = true;
      used[slotKey(ib, `${band}<`)] = true;
      // carril libre: el primero que no se solape con otro atajo del mismo lado
      const list = lanes[def.lane === 'top' ? 'top' : 'bottom'];
      let lane = 0;
      while (list.some((r) => r.lane === lane && r.a.x < b.x + 40 && a.x < r.b.x + 40)) lane++;
      const ys = def.lane === 'top' ? L.laneTop : L.laneBottom;
      const open = isRouteOpen(def);
      const r = { def, id: def.id, a, b, lane, laneY: ys[Math.min(lane, ys.length - 1)], open, shown: open && !waiting.has(`route:${def.id}`) };
      list.push(r);
      this.routes.push(r);
    });
    // 2) puntos secretos: una casilla fija por nivel (no depende de lo descubierto)
    this.freeSlots = [];
    WORLDS.forEach((w, i) => {
      const order = SLOT_ORDER[w.id % 2 === 1 ? 'odd' : 'even'];
      (SECRET_BY_WORLD[w.id] || []).forEach((level, n) => {
        let slot = secretSlot(level);
        if (!slot || !order.includes(slot) || used[slotKey(i, slot)]) slot = order.find((s) => !used[slotKey(i, s)]);
        if (!slot) return; // sin sitio (más de 8 secretos en un mundo): no se dibuja, pero sigue en LevelSelect
        used[slotKey(i, slot)] = true;
        const p = slotPos(this.points[i].x, slot);
        const state = secretState(level.id);
        const pre = hints[`level:${level.id}`] ? 'hinted' : 'hidden';
        this.nodes.push({ id: level.id, level, worldId: w.id, worldIndex: i, kind: secretKind(level, n), slot, up: slot[0] === 'U', x: p.x, y: p.y, state, shown: waiting.has(level.id) ? pre : state, fx: [] });
      });
      // 3) casillas junto al mundo que quedan libres → decorado grande
      order.slice(0, 4).forEach((slot) => !used[slotKey(i, slot)] && this.freeSlots.push({ worldId: w.id, slot, ...slotPos(this.points[i].x, slot) }));
    });
  }

  // ---------------------------------------------------------------------------
  // Fondo y decorado
  // ---------------------------------------------------------------------------
  /** Fondo ilustrado: cielo-mar en degradado, olas, islotes y nubes con parallax */
  drawBackdrop() {
    const sky = this.add.graphics().setScrollFactor(0).setDepth(-100);
    sky.fillGradientStyle(0x6fd3ff, 0x6fd3ff, 0x2f9fe0, 0x2f9fe0, 1);
    sky.fillRect(0, 0, GAME_W, GAME_H);
    // olas (capa lejana, parallax 0.4)
    const far = this.add.graphics().setScrollFactor(0.4).setDepth(-95);
    const farW = this.contentW * 0.4 + GAME_W;
    for (let row = 0; row < 7; row++) {
      const y = 170 + row * 104;
      far.lineStyle(5, 0xffffff, 0.18 + row * 0.02);
      for (let x = (row % 2) * 90; x < farW; x += 180) {
        far.beginPath();
        far.arc(x, y, 26, Phaser.Math.DegToRad(200), Phaser.Math.DegToRad(340));
        far.strokePath();
      }
    }
    // islotes decorativos de fondo (arena + hierba)
    const deco = this.add.graphics().setScrollFactor(0.6).setDepth(-90);
    const decoW = this.contentW * 0.6 + GAME_W;
    const rnd = new Phaser.Math.RandomDataGenerator(['mapa']);
    for (let x = 140; x < decoW; x += rnd.between(330, 520)) {
      const y = rnd.between(150, 800);
      const r = rnd.between(34, 60);
      deco.fillStyle(0x1f86c4, 0.5).fillEllipse(x, y + 10, r * 2.6, r * 0.9);
      deco.fillStyle(0xf6d88f, 1).fillEllipse(x, y, r * 2.2, r * 0.7);
      deco.fillStyle(0x6cc04a, 1).fillEllipse(x, y - 6, r * 1.6, r * 0.45);
    }
    // nubes
    if (this.textures.exists('fx_cloud')) {
      for (let i = 0; i < 8; i++) {
        const c = this.add.image(Phaser.Math.Between(0, this.contentW), Phaser.Math.Between(140, 800), 'fx_cloud');
        c.setScrollFactor(0.8).setAlpha(0.5).setScale(Phaser.Math.FloatBetween(0.45, 0.8)).setDepth(-85);
        this.tweens.add({ targets: c, x: c.x + Phaser.Math.Between(120, 260), duration: Phaser.Math.Between(16000, 26000), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
    }
  }

  /** Islote de arena y hierba bajo un punto del mapa */
  drawIslet(g, x, y, w, color = 0x6cc04a) {
    g.fillStyle(0x1f86c4, 0.5).fillEllipse(x, y + 9, w * 1.2, w * 0.34);
    g.fillStyle(0xf6d88f, 1).fillEllipse(x, y, w, w * 0.28);
    g.fillStyle(color, 1).fillEllipse(x, y - 5, w * 0.78, w * 0.18);
  }

  /** Decorado propio de cada mundo junto a su isla + decorado grande en las casillas libres */
  drawDecor() {
    const g = this.add.graphics().setDepth(D.decor - 1);
    WORLDS.forEach((w, i) => {
      const p = this.points[i];
      const locked = !isWorldUnlocked(w.id);
      (WORLD_DECOR[w.id] || []).forEach(([key, dx, dy, size]) => {
        const im = this.img(key, size, p.x + dx, p.y + dy).setOrigin(0.5, 1).setDepth(D.decor);
        if (dy > 0) this.drawIslet(g, p.x + dx, p.y + dy - 6, size * 1.1, this.landColor(w));
        if (locked) im.setTint(0x8f98a8);
      });
    });
    this.freeSlots.forEach((s) => {
      const list = SLOT_DECOR[s.worldId] || [];
      if (!list.length) return;
      const w = WORLDS[s.worldId - 1];
      const key = list[(s.worldId * 3 + s.slot.charCodeAt(0) + s.slot.charCodeAt(1)) % list.length];
      this.drawIslet(g, s.x, s.y + NODE * 0.4, NODE * 1.15, this.landColor(w));
      const im = this.img(key, NODE * 0.92, s.x, s.y + NODE * 0.42).setOrigin(0.5, 1).setDepth(D.decor);
      if (!isWorldUnlocked(s.worldId)) im.setTint(0x8f98a8);
    });
  }

  landColor(world) {
    return Phaser.Display.Color.ValueToColor(world.color).darken(12).color;
  }

  /** Camino punteado sinuoso que une los mundos; dorado hasta el mundo actual */
  drawPath() {
    const pts = [...this.points];
    const curve = new Phaser.Curves.Spline(pts);
    const len = curve.getLength();
    const n = Math.floor(len / 30);
    const g = this.add.graphics().setDepth(D.path);
    const curX = this.points[this.curWorld - 1].x;
    for (let i = 0; i <= n; i++) {
      const p = curve.getPoint(i / n);
      const done = p.x <= curX;
      g.fillStyle(0x000000, 0.2).fillCircle(p.x, p.y + 4, 9);
      g.fillStyle(COLORS.border, 1).fillCircle(p.x, p.y, 10);
      g.fillStyle(done ? COLORS.gold : 0xffffff, 1).fillCircle(p.x, p.y, 7);
    }
  }

  /** Puntos de un sendero curvo de (x1,y1) a (x2,y2), separados `gap` px */
  trailPoints(x1, y1, x2, y2, gap = 20, bend = 0.18) {
    const mx = (x1 + x2) / 2 - (y2 - y1) * bend;
    const my = (y1 + y2) / 2 + (x2 - x1) * bend;
    const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(x1, y1), new Phaser.Math.Vector2(mx, my), new Phaser.Math.Vector2(x2, y2));
    const n = Math.max(2, Math.floor(curve.getLength() / gap));
    const out = [];
    for (let i = 0; i <= n; i++) out.push(curve.getPoint(i / n));
    return out;
  }

  drawDots(g, pts, count, color, r = 6) {
    g.clear();
    for (let i = 0; i < Math.min(count, pts.length); i++) {
      const p = pts[i];
      g.fillStyle(0x000000, 0.18).fillCircle(p.x, p.y + 3, r + 1);
      g.fillStyle(COLORS.border, 1).fillCircle(p.x, p.y, r + 2);
      g.fillStyle(color, 1).fillCircle(p.x, p.y, r);
    }
  }

  // ---------------------------------------------------------------------------
  // Mundos
  // ---------------------------------------------------------------------------
  /** Tarjeta de un mundo: miniatura redondeada, nombre, estrellas, candado o jefe derrotado, indicadores */
  makeCard(world, i) {
    const p = this.points[i];
    const state = worldState(world.id);
    const unlocked = state !== 'locked';
    const complete = isWorldComplete(world.id);
    const perfect = state === 'perfect';
    const c = this.add.container(p.x, p.y);
    c.world = world;
    c.unlocked = unlocked;
    c.state = state;

    // "isla" bajo la tarjeta
    const base = this.add.graphics();
    base.fillStyle(0x1f86c4, 0.55).fillEllipse(0, CARD_H / 2 + 24, CARD_W + 120, 64);
    base.fillStyle(0xf6d88f, 1).fillEllipse(0, CARD_H / 2 + 13, CARD_W + 84, 54);
    base.fillStyle(this.landColor(world), 1).fillEllipse(0, CARD_H / 2 + 4, CARD_W + 36, 36);
    c.add(base);

    // marco + miniatura (marco de oro con las tres estrellas en todo)
    const frame = this.add.graphics();
    Theme.drawPanel(frame, -CARD_W / 2 - 9, -CARD_H / 2 - 9, CARD_W + 18, CARD_H + 18, { radius: 30, fill: !unlocked ? 0x8a8f98 : perfect ? COLORS.gold : world.color, borderWidth: 9, shadow: 12 });
    c.add(frame);
    const key = makeRoundedThumb(this, `wm_thumb_${world.id}`, world.bg, CARD_W - 8, CARD_H - 8, { radius: 22, grey: !unlocked });
    if (key) c.add(this.add.image(0, 0, key));
    if (!unlocked) {
      const dark = this.add.graphics();
      dark.fillStyle(0x0b1630, 0.45).fillRoundedRect(-CARD_W / 2 + 4, -CARD_H / 2 + 4, CARD_W - 8, CARD_H - 8, 22);
      c.add(dark);
    }

    // número del mundo (medallón)
    const mx = -CARD_W / 2 + 14;
    const my = -CARD_H / 2 + 10;
    const med = this.add.graphics();
    med.fillStyle(COLORS.border, 1).fillCircle(mx, my, 34);
    med.fillStyle(unlocked ? COLORS.primary : COLORS.grey, 1).fillCircle(mx, my, 28);
    med.fillStyle(0xffffff, 0.3).fillEllipse(mx, my - 12, 34, 13);
    c.add(med);
    c.add(this.add.text(mx, my - 2, String(world.id), { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '36px', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 6 }).setOrigin(0.5));

    // nombre en una cinta bajo la tarjeta
    const nameT = this.add.text(0, CARD_H / 2 + 17, world.name, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '25px', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 6, align: 'center' }).setOrigin(0.5);
    if (nameT.width > CARD_W + 30) nameT.setScale((CARD_W + 30) / nameT.width);
    const rw = Math.min(CARD_W + 50, nameT.displayWidth + 44);
    const rib = this.add.graphics();
    rib.fillStyle(COLORS.border, 1).fillRoundedRect(-rw / 2 - 4, CARD_H / 2 - 6, rw + 8, 48, 20);
    rib.fillStyle(unlocked ? COLORS.primary : COLORS.greyDark, 1).fillRoundedRect(-rw / 2, CARD_H / 2 - 2, rw, 40, 18);
    c.add(rib);
    c.add(nameT);

    if (unlocked) {
      // estrellas del mundo x/30 (arriba a la derecha)
      const st = worldStars(world.id);
      const px = CARD_W / 2 - 128;
      const py = -CARD_H / 2 - 26;
      const pill = this.add.graphics();
      pill.fillStyle(COLORS.border, 1).fillRoundedRect(px, py, 140, 48, 24);
      pill.fillStyle(perfect ? 0xfff0b3 : COLORS.panel, 1).fillRoundedRect(px + 4, py + 4, 132, 40, 20);
      c.add(pill);
      if (this.textures.exists('icon_star')) c.add(fitImage(this.add.image(px + 26, py + 23, 'icon_star'), 34));
      c.add(this.add.text(px + 86, py + 23, `${st}/${worldMaxStars(world.id)}`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '24px', color: '#2B2D42' }).setOrigin(0.5));
      c.starsText = `${st}/${worldMaxStars(world.id)}`;
    } else {
      // candado y estrellas necesarias
      if (this.textures.exists('icon_lock')) {
        const lock = fitImage(this.add.image(0, -22, 'icon_lock'), 80);
        c.add(lock);
        this.tweens.add({ targets: lock, angle: { from: -5, to: 5 }, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      const req = this.add.container(0, 46);
      const rg = this.add.graphics();
      rg.fillStyle(COLORS.border, 1).fillRoundedRect(-76, -23, 152, 46, 23);
      rg.fillStyle(COLORS.panel, 1).fillRoundedRect(-72, -19, 144, 38, 19);
      req.add(rg);
      if (this.textures.exists('icon_star')) req.add(fitImage(this.add.image(-42, 0, 'icon_star'), 32));
      req.add(this.add.text(16, -1, String(world.requiredStars), { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '26px', color: '#2B2D42' }).setOrigin(0.5));
      c.add(req);
    }

    const bx = CARD_W / 2 - 4;
    const by = CARD_H / 2 - 34;
    if (complete) {
      // jefe derrotado (mundo superado) + marca verde
      const bg = this.add.graphics();
      bg.fillStyle(COLORS.border, 1).fillCircle(bx, by, 42);
      bg.fillStyle(COLORS.gold, 1).fillCircle(bx, by, 37);
      c.add(bg);
      const bk = this.finalBossTexture(world.id);
      if (bk) c.add(fitImage(this.add.image(bx, by + 2, bk), 64));
      const chk = this.add.graphics();
      this.drawCheck(chk, bx + 28, by + 28, 18);
      c.add(chk);
    } else if (unlocked) {
      // pendiente: banderín rojo
      const fl = this.add.graphics();
      this.drawFlag(fl, bx + 2, by + 6, 1);
      c.add(fl);
    }
    if (perfect) {
      // tres estrellas en todo: estrella de oro
      const sx = -CARD_W / 2 + 4;
      const sy = CARD_H / 2 - 34;
      const glow = this.img('mapfx_glow', 120, sx, sy).setTint(0xfff59d).setAlpha(0.8);
      const star = this.img('obj_goldstar', 76, sx, sy);
      c.add([glow, star]);
      this.tweens.add({ targets: glow, alpha: 0.35, scale: glow.scale * 1.25, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.tweens.add({ targets: star, angle: { from: -8, to: 8 }, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    // EXPANSIÓN 2.0: cinta "¡NUEVO!" en los mundos nuevos hasta completarlos
    if (world.id > 6 && !complete) {
      const tg = this.add.container(-CARD_W / 2 + 112, -CARD_H / 2 - 22);
      const tgg = this.add.graphics();
      tgg.fillStyle(COLORS.border, 1).fillRoundedRect(-58, -19, 116, 38, 19);
      tgg.fillStyle(COLORS.bad, 1).fillRoundedRect(-54, -15, 108, 30, 15);
      tgg.fillStyle(0xffffff, 0.3).fillRoundedRect(-48, -12, 96, 8, 4);
      tg.add(tgg);
      tg.add(this.add.text(0, -1, '¡NUEVO!', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '20px', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 4 }).setOrigin(0.5));
      tg.setAngle(-8);
      c.add(tg);
      this.tweens.add({ targets: tg, scale: 1.1, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    // secretos del mundo: una ficha por nivel secreto (oculto = «?»)
    c.pips = this.add.container(0, CARD_H / 2 + 60);
    c.add(c.pips);
    this.cards.push(c);
    this.refreshPips(world.id);

    // interacción: toque (no arrastre) → seleccionar nivel
    c.setSize(CARD_W + 20, CARD_H + 56);
    c.setInteractive({ useHandCursor: true });
    c.on('pointerdown', () => {
      if (this.busy) return;
      this.tweens.killTweensOf(c);
      this.tweens.add({ targets: c, scale: 0.96, duration: 80 });
    });
    c.on('pointerout', () => !this.busy && this.tweens.add({ targets: c, scale: 1, duration: 120 }));
    c.on('pointerup', () => {
      if (this.busy) return;
      this.tweens.add({ targets: c, scale: 1, duration: 120 });
      if (!this.scroller.wasTap()) return;
      this.openWorld(c);
    });

    // entrada escalonada
    c.setScale(0.7).setAlpha(0);
    this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 420, delay: 120 + i * 70, ease: 'Back.easeOut' });
  }

  drawCheck(g, x, y, r) {
    g.fillStyle(COLORS.border, 1).fillCircle(x, y, r + 4);
    g.fillStyle(COLORS.ok, 1).fillCircle(x, y, r);
    g.lineStyle(Math.max(3, r / 3), 0xffffff, 1);
    g.beginPath();
    g.moveTo(x - r * 0.55, y);
    g.lineTo(x - r * 0.12, y + r * 0.44);
    g.lineTo(x + r * 0.6, y - r * 0.44);
    g.strokePath();
  }

  drawFlag(g, x, y, s) {
    g.fillStyle(0x000000, 0.2).fillEllipse(x, y + 26 * s, 26 * s, 8 * s);
    g.fillStyle(COLORS.border, 1).fillRoundedRect(x - 4 * s, y - 34 * s, 8 * s, 62 * s, 3);
    g.fillStyle(COLORS.border, 1).fillTriangle(x + 2 * s, y - 38 * s, x + 46 * s, y - 20 * s, x + 2 * s, y - 2 * s);
    g.fillStyle(COLORS.bad, 1).fillTriangle(x + 4 * s, y - 32 * s, x + 36 * s, y - 20 * s, x + 4 * s, y - 8 * s);
  }

  /** Fichas de secretos bajo la cinta de un mundo (se redibujan tras un descubrimiento) */
  refreshPips(worldId) {
    const c = this.cards.find((k) => k.world.id === worldId);
    if (!c || !c.pips) return;
    c.pips.removeAll(true);
    const sum = worldSecretSummary(worldId);
    if (!sum.total) return;
    const waiting = new Set((this.queue || []).map((q) => q.key));
    const gap = 34;
    const g = this.add.graphics();
    c.pips.add(g);
    const x0 = (-(sum.total - 1) * gap) / 2;
    g.fillStyle(COLORS.border, 0.85).fillRoundedRect(x0 - 24, -19, (sum.total - 1) * gap + 48, 38, 19);
    sum.list.forEach((s, i) => {
      const x = x0 + i * gap;
      const state = waiting.has(s.id) ? 'hidden' : s.state;
      if (!FOUND[state]) {
        g.fillStyle(0x24345c, 1).fillCircle(x, 0, 13);
        c.pips.add(this.add.text(x, -1, '?', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '20px', color: state === 'hinted' ? '#FFE082' : '#8FA3D9' }).setOrigin(0.5));
      } else {
        g.fillStyle(state === 'perfect' ? COLORS.gold : state === 'completed' ? COLORS.ok : 0xffffff, 1).fillCircle(x, 0, 15);
        g.fillStyle(PURPLE, 1).fillCircle(x, 0, 11);
        c.pips.add(this.img('icon_secret_level', 22, x, 0));
      }
    });
    c.secrets = sum;
  }

  /** Textura del jefe final del mundo (versión "derrotado" si existe); v1 → Rey Gremlin */
  finalBossTexture(worldId) {
    let key = null;
    try {
      const lv = (LEVELS_BY_WORLD[worldId] || [])[getFinalLevelIndex(worldId)];
      key = lv ? bossTextureForLevel(lv) : null;
    } catch (e) {
      key = null;
    }
    if (!key) key = 'boss_king';
    if (this.textures.exists(`${key}_hurt`)) return `${key}_hurt`;
    return this.textures.exists(key) ? key : null;
  }

  /** Ambiente de los mundos nuevos detrás de sus tarjetas: niebla de sombras (7) y galaxia (8) */
  drawRealmMoods() {
    const blob = (key, inner, outer) => {
      if (this.textures.exists(key)) return key;
      const S = 512;
      const tex = this.textures.createCanvas(key, S, S);
      const ctx = tex.getContext();
      const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      g.addColorStop(0, inner);
      g.addColorStop(0.55, inner.replace(/[\d.]+\)$/, '0.55)'));
      g.addColorStop(1, outer);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
      tex.refresh();
      return key;
    };
    const p7 = this.points[6];
    const p8 = this.points[7];
    if (p7) {
      const x = p7.x;
      this.add.image(x, BASE_Y + 10, blob('wm_mood7', 'rgba(52,28,96,0.75)', 'rgba(52,28,96,0)')).setDisplaySize(820, 900).setDepth(-60);
      // murciélagos que revolotean
      for (let i = 0; i < 4; i++) {
        const b = this.add.graphics().setDepth(-55);
        b.fillStyle(0x1b1030, 0.85);
        b.fillEllipse(0, 0, 14, 12);
        b.fillTriangle(-4, 0, -26, -10, -18, 6);
        b.fillTriangle(4, 0, 26, -10, 18, 6);
        b.setPosition(x - 230 + i * 150, BASE_Y - 130 + (i % 2) * 260);
        this.tweens.add({ targets: b, y: b.y - 30, x: b.x + 40, duration: 1600 + i * 300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        this.tweens.add({ targets: b, scaleY: 0.6, duration: 160, yoyo: true, repeat: -1 });
      }
    }
    if (p8) {
      const x = p8.x;
      this.add.image(x, BASE_Y - 10, blob('wm_mood8', 'rgba(10,22,70,0.8)', 'rgba(10,22,70,0)')).setDisplaySize(860, 920).setDepth(-60);
      const g = this.add.graphics().setDepth(-58);
      // planeta con anillo y una luna
      g.fillStyle(0xff8a65, 0.95).fillCircle(x + 330, BASE_Y - 60, 30);
      g.fillStyle(0xffffff, 0.3).fillCircle(x + 320, BASE_Y - 71, 10);
      g.lineStyle(5, 0xffe082, 0.9).strokeEllipse(x + 330, BASE_Y - 60, 100, 22);
      g.fillStyle(0x80deea, 0.9).fillCircle(x - 330, BASE_Y + 60, 18);
      g.fillStyle(0xffffff, 0.35).fillCircle(x - 336, BASE_Y + 54, 6);
      // estrellas que titilan
      const rnd = new Phaser.Math.RandomDataGenerator(['galaxia']);
      for (let i = 0; i < 28; i++) {
        const st = this.add.star(x + rnd.between(-360, 360), BASE_Y + rnd.between(-330, 360), 4, 2, 6, 0xffffff, 1).setDepth(-58);
        st.setAlpha(rnd.realInRange(0.3, 1));
        this.tweens.add({ targets: st, alpha: 0.15, scale: 0.6, duration: rnd.between(600, 1500), yoyo: true, repeat: -1, delay: rnd.between(0, 1200) });
      }
    }
  }

  openWorld(c) {
    const w = c.world;
    if (!c.unlocked) {
      AudioManager.play('wrong');
      this.tweens.add({ targets: c, x: c.x + 12, duration: 50, yoyo: true, repeat: 3 });
      const need = Math.max(0, w.requiredStars - SaveManager.totalStars());
      Toast.show(this, `Te faltan ${need} estrellas (o vence al jefe del mundo ${w.id - 1})`, { icon: 'icon_lock', color: COLORS.enemy });
      return;
    }
    AudioManager.play('click');
    Transitions.go(this, 'LevelSelect', { worldId: w.id });
  }

  /** Pájaro marcador saltando sobre el mundo actual */
  makeMarker() {
    const p = this.points[this.curWorld - 1];
    const unlocked = SaveManager.get().birds.unlocked || ['red'];
    const bird = BIRDS.find((b) => b.id === unlocked[0]) || BIRDS[0];
    const x = p.x - 50;
    const y = p.y - CARD_H / 2 - 40;
    const shadow = this.add.ellipse(x, y + 38, 54, 12, 0x000000, 0.25).setDepth(D.marker);
    const m = fitImage(this.add.image(x, y, bird.texture), 70).setDepth(D.marker);
    const sy = m.scaleY;
    this.tweens.add({ targets: m, y: y - 22, duration: 520, yoyo: true, repeat: -1, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: m, scaleY: sy * 0.9, duration: 260, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: shadow, scaleX: 0.7, alpha: 0.12, duration: 520, yoyo: true, repeat: -1, ease: 'Quad.easeOut' });
    const tag = Theme.text(this, x, y - 62, '¡Aquí!', { size: 24, style: 'heading', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 6 }).setDepth(D.marker);
    this.tweens.add({ targets: tag, y: tag.y - 6, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.marker = m;
  }

  /** El texto de ayuda inferior se quita al primer deslizamiento (deja libre la franja de los atajos) */
  hideHelp() {
    if (!this.helpHint || this.helpGone || !this.scroller || this.helpPos0 == null || Math.abs(this.scroller.pos - this.helpPos0) < 30) return;
    this.helpGone = true;
    if (this.helpTween) this.helpTween.stop();
    this.tweens.add({ targets: this.helpHint, alpha: 0, duration: 250 });
  }

  /** Flechas (para ratón) que desplazan un mundo. Van en las esquinas de abajo para no tapar tarjetas. */
  makeArrows() {
    const mk = (x, dir) =>
      new Button(this, x, GAME_H - 58, {
        width: 84,
        height: 84,
        color: 'primary',
        drawIcon: dir > 0 ? 'next' : 'back',
        onClick: () => !this.busy && this.scroller.scrollTo(this.scroller.pos + dir * STEP),
      }).setDepth(DEPTHS.hud);
    this.arrowL = mk(58, -1);
    this.arrowR = mk(GAME_W - 58, 1);
  }

  updateArrows() {
    if (!this.arrowL) return;
    const pos = this.cameras.main.scrollX;
    this.arrowL.setVisible(pos > 10);
    this.arrowR.setVisible(pos < this.scroller.max - 10);
  }

  // ---------------------------------------------------------------------------
  // Puntos secretos
  // ---------------------------------------------------------------------------
  buildNode(node) {
    node.c = this.add.container(node.x, node.y).setDepth(D.node);
    node.trailG = this.add.graphics().setDepth(D.trail);
    const wp = this.points[node.worldIndex];
    const ty = node.y + (node.up ? NODE * 0.46 : -NODE * 0.42);
    node.trail = this.trailPoints(wp.x + (node.x - wp.x) * 0.35, wp.y, node.x, ty, 20, node.up ? 0.12 : -0.12);
    const c = node.c;
    c.on('pointerdown', () => {
      if (this.busy) return;
      this.tweens.add({ targets: c, scale: 0.93, duration: 80 });
    });
    c.on('pointerout', () => !this.busy && c.scale < 1 && this.tweens.add({ targets: c, scale: 1, duration: 120 }));
    c.on('pointerup', () => {
      if (this.busy) return;
      this.tweens.add({ targets: c, scale: 1, duration: 120 });
      if (this.scroller.wasTap()) this.tapNode(node.id);
    });
    this.renderNode(node, node.shown);
    if (FOUND[node.shown]) this.drawDots(node.trailG, node.trail, node.trail.length, node.shown === 'perfect' ? COLORS.gold : 0xd1b3ff, 5);
  }

  /** Añade un tween que pertenece al dibujo actual del punto (se detiene al redibujar) */
  nodeTween(node, cfg) {
    const t = this.tweens.add(cfg);
    node.fx.push(t);
    return t;
  }

  /** Dibuja un punto secreto en un estado: hidden | hinted | discovered | completed | perfect */
  renderNode(node, state) {
    const c = node.c;
    node.fx.forEach((t) => t.remove());
    node.fx = [];
    c.removeAll(true);
    c.setScale(1).setAngle(0).setAlpha(1);
    node.shown = state;
    node.art = null;
    node.cloud = null;
    const kind = SECRET_KINDS[node.kind] || SECRET_KINDS.cave;
    const found = !!FOUND[state];
    const hot = found || state === 'hinted';
    if (c.input) c.input.enabled = hot;
    else if (hot) {
      c.setSize(NODE + 30, NODE + 50);
      c.setInteractive({ useHandCursor: true });
    }

    if (!found) {
      // OCULTO: no se ve nada. Solo las montañas están ahí (cerradas), como una más del paisaje.
      if (node.kind === 'mountain') {
        const g = this.add.graphics();
        this.drawIslet(g, 0, NODE * 0.4, NODE * 1.15, this.landColor(WORLDS[node.worldIndex]));
        node.art = this.img(kind.texture, NODE * 0.92, 0, NODE * 0.42).setOrigin(0.5, 1);
        c.add([g, node.art]);
      }
      if (state === 'hinted') {
        // PISTA comprada: una nube con un brillo sutil
        const glow = this.img('mapfx_glow', NODE * 1.5).setTint(0xfff59d).setAlpha(0.35);
        const cloud = this.img('map_cloud', NODE, 0, node.kind === 'mountain' ? -NODE * 0.2 : 0).setAlpha(0.95);
        const q = this.add.text(0, cloud.y - 4, '?', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '50px', color: '#7E57C2', stroke: '#FFFFFF', strokeThickness: 8 }).setOrigin(0.5);
        c.add([glow, cloud, q]);
        this.nodeTween(node, { targets: glow, alpha: 0.12, scale: glow.scale * 1.2, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        this.nodeTween(node, { targets: [cloud, q], y: '-=7', duration: 1700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        node.cloud = cloud;
      }
      return;
    }

    // DESCUBIERTO / SUPERADO / PERFECTO
    const perfect = state === 'perfect';
    const fresh = state === 'discovered';
    if (node.kind !== 'island' && node.kind !== 'castle') {
      const g = this.add.graphics();
      this.drawIslet(g, 0, NODE * 0.4, NODE * 1.15, this.landColor(WORLDS[node.worldIndex]));
      c.add(g);
    }
    if (fresh || perfect) {
      const glow = this.img('mapfx_glow', NODE * 1.7).setTint(perfect ? 0xffe082 : 0xd1a3ff).setAlpha(perfect ? 0.75 : 0.85);
      c.add(glow);
      this.nodeTween(node, { targets: glow, alpha: 0.3, scale: glow.scale * 1.18, duration: fresh ? 800 : 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    node.art = this.img(kind.open || kind.texture, NODE, 0, NODE * 0.42).setOrigin(0.5, 1);
    if (node.kind === 'island' || node.kind === 'castle') node.art.y = NODE * 0.5;
    c.add(node.art);
    if (fresh) this.nodeTween(node, { targets: node.art, y: node.art.y - 7, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // estrellas y nombre: encima en la franja de arriba, debajo en la de abajo
    const stars = SecretLevels.stars(node.id);
    const dir = node.up ? -1 : 1;
    const sy = node.up ? node.art.y - node.art.displayHeight - 16 : NODE * 0.42 + 24;
    for (let i = 0; i < 3; i++) {
      const s = this.img('icon_star', 24, (i - 1) * 26, sy);
      if (i >= stars) s.setTint(0x26355c).setAlpha(0.75);
      c.add(s);
    }
    const name = this.add
      .text(0, sy + dir * 16, node.level.name || kind.label, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '21px', color: perfect ? '#FFE082' : '#FFFFFF', stroke: '#3b2466', strokeThickness: 6 })
      .setOrigin(0.5, node.up ? 1 : 0);
    if (name.width > 200) name.setScale(Math.max(0.72, 200 / name.width)); // una sola línea: no pisa la barra ni los atajos
    c.add(name);

    // insignia de estado (arriba a la derecha del dibujo)
    const bx = NODE * 0.44;
    const by = node.up ? -NODE * 0.12 : -NODE * 0.36;
    const bg = this.add.graphics();
    if (fresh) {
      bg.fillStyle(COLORS.border, 1).fillCircle(0, 0, 21);
      bg.fillStyle(PURPLE, 1).fillCircle(0, 0, 17);
      const badge = this.add.container(bx, by, [bg, this.add.text(0, -1, '!', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '28px', color: '#FFFFFF' }).setOrigin(0.5)]);
      c.add(badge);
      this.nodeTween(node, { targets: badge, scale: 1.2, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    } else if (perfect) {
      bg.fillStyle(COLORS.border, 1).fillCircle(bx, by, 23);
      bg.fillStyle(COLORS.gold, 1).fillCircle(bx, by, 19);
      c.add([bg, this.img('icon_star', 30, bx, by)]);
    } else {
      this.drawCheck(bg, bx, by, 17);
      c.add(bg);
    }
  }

  /** Toque en un punto secreto (también para QA) */
  tapNode(id) {
    const node = this.nodes.find((n) => n.id === id);
    if (!node || this.busy || this.__modals) return false;
    if (FOUND[node.shown]) this.showSecretCard(node);
    else if (node.shown === 'hinted') this.showHint(node);
    else return false;
    return true;
  }

  /** Ficha de un nivel secreto descubierto: nombre, tipo, estrellas, récord y «¡Jugar!» */
  showSecretCard(node) {
    const lv = node.level;
    const kind = SECRET_KINDS[node.kind] || SECRET_KINDS.cave;
    const type = SECRET_TYPES[lv.secretType] || SECRET_TYPES.hidden;
    AudioManager.play('click');
    const m = Modal.open(this, { w: 900, h: 520, title: kind.label, ribbonColor: PURPLE });
    const p = m.panel;
    const glow = this.img('mapfx_glow', 300, -290, -70).setTint(0xd1a3ff).setAlpha(0.7);
    const art = this.img(kind.open || kind.texture, 210, -290, -70);
    p.add(glow);
    p.add(art);
    p.add(Theme.text(this, 110, -168, lv.name || kind.label, { size: 40, style: 'heading', color: '#5D3A1A', wrap: 520 }));
    const ty = this.img(type.icon, 40, -60, -112);
    const tt = Theme.text(this, 0, -112, type.name, { size: 26, color: '#7E57C2' }).setOrigin(0, 0.5);
    ty.x = 110 - (tt.width + 50) / 2 + 20;
    tt.x = ty.x + 30;
    p.add(ty);
    p.add(tt);
    if (lv.description) p.add(Theme.text(this, 110, -40, lv.description, { size: 25, color: '#5D3A1A', wrap: 520 }));
    const stars = SecretLevels.stars(node.id);
    for (let i = 0; i < 3; i++) {
      const s = this.img('icon_star', 60, -290 + (i - 1) * 66, 70);
      if (i >= stars) s.setTint(0x6b5a48).setAlpha(0.45);
      p.add(s);
    }
    const best = SecretLevels.best(node.id);
    const done = SecretLevels.isCompleted(node.id);
    const rw = lv.rewards || {};
    // todos los premios de la primera vez (monedas, gemas, pistas, fragmentos, cofres, insignia…): la misma
    // lista que enseñan la pantalla de descubrimiento y la Victoria
    const prize = SecretLevels.rewardItems(lv)
      .map((it) => (it.icon === 'icon_cat_hat' ? 'un premio sorpresa' : it.label))
      .filter(Boolean)
      .join(', ');
    const line = done ? `Mejor puntuación: ${best}` : prize ? `Premio la primera vez: ${prize}` : '¡Todavía no lo has superado!';
    p.add(Theme.text(this, 110, 62, line, { size: 25, color: done ? '#2E7D32' : '#B26A00', wrap: 520 }));
    p.add(new Button(this, -170, 180, { text: 'Cerrar', width: 260, height: 92, color: 'grey', fontSize: 34, onClick: () => m.close() }));
    p.add(
      new Button(this, 170, 180, {
        text: done ? 'Jugar otra vez' : '¡Jugar!',
        width: 340,
        height: 92,
        color: 'ok',
        fontSize: 36,
        drawIcon: 'play',
        onClick: () => {
          if (this.leaving) return;
          this.leaving = true;
          Transitions.go(this, 'Game', launchDataFor(node.id) || { secretId: node.id });
        },
      }),
    );
    this.openModal = m;
    return m;
  }

  /** Nube con pista: enseña la pista comprada (sin decir el nombre del nivel) */
  showHint(node) {
    AudioManager.play('map_hint');
    const m = Modal.open(this, { w: 820, h: 440, title: 'Pista', ribbonColor: COLORS.gold });
    const p = m.panel;
    p.add(this.img('icon_hint', 110, 0, -110));
    p.add(Theme.text(this, 0, 10, SecretLevels.hintFor(node.id) || 'Aquí se esconde algo… ¡sigue explorando!', { size: 30, color: '#5D3A1A', wrap: 700 }));
    p.add(new Button(this, 0, 150, { text: '¡Vale!', width: 280, height: 88, color: 'ok', fontSize: 36, onClick: () => m.close() }));
    this.openModal = m;
    return m;
  }

  // ---------------------------------------------------------------------------
  // Atajos entre mundos
  // ---------------------------------------------------------------------------
  buildRoute(r) {
    const up = r.def.lane === 'top';
    const off = up ? -NODE * 0.5 : NODE * 0.5;
    // línea: baja (o sube) desde cada extremo hasta su carril y lo recorre
    const pts = [];
    const stepTo = (x1, y1, x2, y2) => {
      const n = Math.max(1, Math.round(Phaser.Math.Distance.Between(x1, y1, x2, y2) / 22));
      for (let i = 0; i < n; i++) pts.push(new Phaser.Math.Vector2(x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n));
    };
    stepTo(r.a.x, r.a.y + off, r.a.x, r.laneY);
    stepTo(r.a.x, r.laneY, r.b.x, r.laneY);
    stepTo(r.b.x, r.laneY, r.b.x, r.b.y + off);
    pts.push(new Phaser.Math.Vector2(r.b.x, r.b.y + off));
    r.pts = pts;
    r.g = this.add.graphics().setDepth(D.lane);
    r.links = this.add.graphics().setDepth(D.trail);
    r.ends = [];
    [
      [r.a, r.def.from, false],
      [r.b, r.def.to, true],
    ].forEach(([p, worldId, flip], idx) => {
      const c = this.add.container(p.x, p.y).setDepth(D.node);
      const g = this.add.graphics();
      if (r.def.texture !== 'map_boat') this.drawIslet(g, 0, NODE * 0.36, NODE, 0x8bc34a);
      const im = this.img(r.def.texture, NODE * 0.9, 0, NODE * 0.4).setOrigin(0.5, 1).setFlipX(flip);
      const sign = this.img('icon_route', 44, NODE * 0.36, -NODE * 0.3);
      const other = idx === 0 ? r.def.to : r.def.from;
      const lbl = this.add
        .text(0, up ? NODE * 0.5 + 8 : -NODE * 0.5 - 8, `Al mundo ${other}`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '20px', color: '#E0F7FA', stroke: '#0d3b66', strokeThickness: 6 })
        .setOrigin(0.5, up ? 0 : 1);
      c.add([g, im, sign, lbl]);
      this.tweens.add({ targets: im, y: im.y - 5, duration: 1500 + idx * 200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      c.setSize(NODE + 20, NODE + 30);
      c.setInteractive({ useHandCursor: true });
      c.on('pointerup', () => !this.busy && this.scroller.wasTap() && this.tapRoute(r.id, idx));
      c.worldId = worldId;
      c.setVisible(r.shown);
      r.ends.push(c);
    });
    // sendero corto de cada extremo a su mundo
    const wa = this.points[r.def.from - 1];
    const wb = this.points[r.def.to - 1];
    const ly = (p) => p.y + (up ? NODE * 0.45 : -NODE * 0.45);
    r.linkPts = [...this.trailPoints(wa.x + CARD_W * 0.3, wa.y, r.a.x, ly(r.a), 20, up ? 0.1 : -0.1), ...this.trailPoints(wb.x - CARD_W * 0.3, wb.y, r.b.x, ly(r.b), 20, up ? -0.1 : 0.1)];
    if (r.shown) this.drawRoute(r, 1);
  }

  /** Dibuja el atajo hasta la fracción f (0..1) de su recorrido */
  drawRoute(r, f) {
    this.drawDots(r.g, r.pts, Math.round(r.pts.length * f), 0x80deea, 5);
    this.drawDots(r.links, r.linkPts, f >= 1 ? r.linkPts.length : 0, 0x80deea, 5);
  }

  /** Toque en un extremo de un atajo: viaje rápido al otro mundo (también para QA) */
  tapRoute(id, end = 0) {
    const r = this.routes.find((k) => k.id === id);
    if (!r || !r.shown || this.busy || this.__modals) return false;
    const target = end === 0 ? r.def.to : r.def.from;
    const [from, to] = end === 0 ? [r.a, r.b] : [r.b, r.a];
    AudioManager.play('map_travel');
    Toast.show(this, `${r.def.name}\n¡Rumbo al mundo ${target}!`, { icon: 'icon_route', color: 0x1976d2, size: 30, duration: 1800 });
    // una luz recorre el atajo mientras la cámara viaja
    const light = this.img('mapfx_glow', 70, from.x, r.laneY).setTint(0xffffff).setDepth(D.fx);
    this.tweens.add({ targets: light, x: to.x, duration: 900, ease: 'Sine.easeInOut', onComplete: () => light.destroy() });
    this.scroller.vel = 0;
    this.scroller.scrollTo(this.points[target - 1].x - GAME_W / 2);
    this.lastTravel = { id, target };
    const card = this.cards[target - 1];
    if (card) this.time.delayedCall(700, () => this.tweens.add({ targets: card, scale: 1.06, duration: 160, yoyo: true, repeat: 1 }));
    return true;
  }

  // ---------------------------------------------------------------------------
  // Animaciones de descubrimiento
  // ---------------------------------------------------------------------------
  /** Reproduce la cola de descubrimientos pendientes (uno tras otro) y después abre 'Discovery' */
  async playQueue() {
    if (!this.alive || this.busy || !this.queue.length) return;
    this.busy = true;
    this.scroller.enabled = false;
    this.scroller.dragging = false;
    const items = this.queue.slice();
    for (const item of items) {
      if (!this.alive) return;
      if (item.type === 'secret') {
        const node = this.nodes.find((n) => n.id === item.id);
        if (node) await this.revealSecret(node);
      } else {
        const r = this.routes.find((k) => k.id === item.id);
        if (r) await this.revealRoute(r);
      }
      if (!this.alive) return;
      markMapSeen(item.key);
      this.queue = this.queue.filter((q) => q.key !== item.key);
      this.revealed.push(item.key);
      if (item.type === 'secret') this.refreshPips(Number(item.id.split('-')[0]));
    }
    if (!this.alive) return;
    await this.wait(250);
    this.setSpeed(1);
    this.busy = false;
    this.scroller.enabled = true;
    // la pantalla especial de descubrimiento de cada nivel (si aún no se ha visto)
    const ids = SecretLevels.pending().filter((id) => this.revealed.includes(id));
    if (ids.length && this.alive) {
      const last = this.nodes.find((n) => n.id === ids[ids.length - 1]);
      Transitions.go(this, 'Discovery', { secretIds: ids, next: { scene: 'WorldMap', data: { worldId: last ? last.worldId : this.curWorld } } });
    }
  }

  /** Partículas sencillas: n imágenes que salen de (x, y) y se desvanecen */
  burst(x, y, key, n, { tint = 0xffffff, size = 26, dist = 80, ms = 700, up = 0, depth = D.fx } = {}) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
      const d = dist * (0.5 + Math.random() * 0.6);
      const p = this.img(key, size * (0.7 + Math.random() * 0.6), x, y).setTint(tint).setDepth(depth);
      this.tweens.add({ targets: p, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.7 - up, alpha: 0, scale: p.scale * 0.4, duration: ms * (0.7 + Math.random() * 0.5), ease: 'Quad.easeOut', onComplete: () => p.destroy() });
    }
  }

  /** Rayos de luz que giran y se apagan detrás de algo recién aparecido */
  rays(x, y, tint = 0xffe082, size = NODE * 2.6) {
    const r = this.img('mapfx_ray', size, x, y).setTint(tint).setDepth(D.node - 1).setAlpha(0);
    const s = r.scale;
    r.setScale(s * 0.3);
    this.tweens.add({ targets: r, alpha: 0.9, scale: s, duration: 350, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: r, angle: 120, duration: 1900 });
    this.tweens.add({ targets: r, alpha: 0, delay: 1100, duration: 800, onComplete: () => r.destroy() });
  }

  ripples(x, y, tint = 0xffffff) {
    for (let i = 0; i < 3; i++) {
      const r = this.img('mapfx_ring', NODE * 0.5, x, y).setTint(tint).setDepth(D.node - 1).setAlpha(0.9);
      const s = r.scale;
      r.setScale(s, s * 0.38);
      this.tweens.add({ targets: r, scaleX: s * 3.4, scaleY: s * 1.3, alpha: 0, delay: i * 220, duration: 900, ease: 'Quad.easeOut', onComplete: () => r.destroy() });
    }
  }

  async revealSecret(node) {
    const kind = SECRET_KINDS[node.kind] || SECRET_KINDS.cave;
    await this.panTo(node.x);
    await this.wait(250);
    if (!this.alive) return;
    // de la nube con pista solo quedan la nube (y la montaña): fuera el «?» y el brillo
    node.fx.forEach((t) => t.remove());
    node.fx = [];
    node.c.list.slice().forEach((o) => o !== node.art && o !== node.cloud && o.type !== 'Graphics' && o.destroy());
    const fn = this[`anim_${node.kind}`] || this.anim_cave;
    await fn.call(this, node, kind);
    if (!this.alive) return;
    // estado real + rebote, sendero que se dibuja punto a punto y rótulo
    this.renderNode(node, node.state);
    node.c.setScale(1.18);
    this.tweens.add({ targets: node.c, scale: 1, duration: 420, ease: 'Back.easeOut' });
    AudioManager.play('map_reveal');
    Toast.show(this, `${kind.verb}\n«${node.level.name || kind.label}»`, { icon: this.tex('icon_secret_level'), color: 0x6a3fb5, size: 32, duration: 1700 });
    this.burst(node.x, node.y, 'particle_star', 10, { size: 26, dist: 130, ms: 900, up: 30 });
    const col = node.state === 'perfect' ? COLORS.gold : 0xd1b3ff;
    for (let i = 1; i <= node.trail.length; i++) {
      this.drawDots(node.trailG, node.trail, i, col, 5);
      if (i % 2 === 0) AudioManager.play('map_step', { pitch: Math.min(12, i / 2), minGap: 0 });
      await this.wait(45);
      if (!this.alive) return;
    }
    await this.wait(1300);
  }

  // --- montaña: tiembla y se abre -------------------------------------------------------------
  async anim_mountain(node, kind) {
    if (node.cloud) this.tweens.add({ targets: node.cloud, alpha: 0, y: node.cloud.y - 60, duration: 400 });
    const m = node.art;
    AudioManager.play('map_rumble');
    this.cameras.main.shake(950, 0.004);
    this.tweens.add({ targets: m, x: { from: -5, to: 5 }, duration: 60, yoyo: true, repeat: 7 });
    for (let i = 0; i < 4; i++) {
      this.burst(node.x + (i % 2 ? 40 : -40), node.y + NODE * 0.36, 'particle_dust', 4, { tint: 0xc9b79a, size: 44, dist: 70, ms: 700, up: 20 });
      await this.wait(230);
    }
    if (!this.alive) return;
    AudioManager.play('map_open');
    this.rays(node.x, node.y + 10, 0xffd54f);
    m.setTexture(this.tex(kind.open));
    fitImage(m, NODE);
    const s = m.scale;
    m.setScale(s * 1.25, s * 0.8);
    this.tweens.add({ targets: m, scaleX: s, scaleY: s, duration: 500, ease: 'Elastic.easeOut' });
    this.burst(node.x, node.y + 20, 'particle_spark', 12, { size: 30, dist: 120, ms: 800, up: 40 });
    await this.wait(900);
  }

  // --- isla: la nube se despeja y la isla sale del mar ------------------------------------------
  async anim_island(node, kind) {
    const c = node.c;
    const clouds = [node.cloud || this.img('map_cloud', NODE * 1.1), this.img('map_cloud', NODE * 1.1).setFlipX(true)];
    clouds.forEach((cl) => !cl.parentContainer && c.add(cl.setAlpha(0)));
    await this.tw({ targets: clouds, alpha: 0.95, duration: 350 });
    const isl = this.img(kind.texture, NODE, 0, NODE * 0.5).setOrigin(0.5, 1);
    c.addAt(isl, 0);
    const s = isl.scale;
    isl.setScale(s * 0.25).setAlpha(0);
    AudioManager.play('map_cloud');
    this.tweens.add({ targets: clouds[0], x: -NODE * 1.3, alpha: 0, duration: 1100, ease: 'Sine.easeIn' });
    this.tweens.add({ targets: clouds[1], x: NODE * 1.3, alpha: 0, duration: 1100, ease: 'Sine.easeIn' });
    await this.wait(450);
    if (!this.alive) return;
    AudioManager.play('map_splash');
    this.ripples(node.x, node.y + NODE * 0.38);
    this.burst(node.x, node.y + NODE * 0.3, 'particle_dust', 8, { tint: 0xb3e5fc, size: 34, dist: 100, ms: 700, up: 50 });
    await this.tw({ targets: isl, scale: s, alpha: 1, duration: 650, ease: 'Back.easeOut' });
    await this.wait(350);
  }

  // --- portal: el anillo de piedra se enciende ---------------------------------------------------
  async anim_portal(node, kind) {
    const c = node.c;
    if (node.cloud) this.tweens.add({ targets: node.cloud, alpha: 0, y: node.cloud.y - 60, duration: 400 });
    const g = this.add.graphics().setAlpha(0);
    this.drawIslet(g, 0, NODE * 0.4, NODE * 1.15, this.landColor(WORLDS[node.worldIndex]));
    const glow = this.img('mapfx_glow', NODE * 0.4, 0, -6).setTint(0xb388ff).setAlpha(0);
    const ring = this.img(kind.texture, NODE, 0, NODE * 0.42).setOrigin(0.5, 1).setTint(0x4a4a66).setAlpha(0);
    c.add([g, glow, ring]);
    await this.tw({ targets: [g, ring], alpha: 1, duration: 450 });
    AudioManager.play('map_portal');
    const gs = glow.scale;
    this.tweens.add({ targets: glow, alpha: 0.95, scale: gs * 6, duration: 900, ease: 'Quad.easeIn' });
    this.tweens.add({ targets: ring, angle: { from: -3, to: 3 }, duration: 70, yoyo: true, repeat: 6 });
    for (let i = 0; i < 4; i++) {
      this.burst(node.x, node.y - 6, 'particle_spark', 5, { tint: 0xd1a3ff, size: 22, dist: 90, ms: 500 });
      await this.wait(220);
    }
    if (!this.alive) return;
    ring.clearTint().setAngle(0);
    this.rays(node.x, node.y, 0xb388ff);
    this.cameras.main.flash(220, 190, 150, 255);
    this.burst(node.x, node.y, 'particle_spark', 14, { tint: 0xe1bee7, size: 30, dist: 150, ms: 900 });
    await this.wait(700);
  }

  // --- cueva: las rocas se apartan y salen luciérnagas ----------------------------------------
  async anim_cave(node, kind) {
    const c = node.c;
    if (node.cloud) this.tweens.add({ targets: node.cloud, alpha: 0, y: node.cloud.y - 60, duration: 400 });
    const g = this.add.graphics().setAlpha(0);
    this.drawIslet(g, 0, NODE * 0.4, NODE * 1.15, this.landColor(WORLDS[node.worldIndex]));
    const cave = this.img(kind.texture, NODE, 0, NODE * 0.42).setOrigin(0.5, 1).setAlpha(0);
    const rocks = [this.img('map_mountain', NODE * 0.8, -18, NODE * 0.42).setOrigin(0.5, 1), this.img('map_mountain', NODE * 0.8, 18, NODE * 0.42).setOrigin(0.5, 1).setFlipX(true)];
    rocks.forEach((r) => r.setAlpha(0));
    c.add([g, cave, ...rocks]);
    await this.tw({ targets: [g, ...rocks], alpha: 1, duration: 400 });
    AudioManager.play('map_rumble');
    this.cameras.main.shake(700, 0.003);
    this.tweens.add({ targets: rocks, y: '+=3', duration: 55, yoyo: true, repeat: 9 });
    this.burst(node.x, node.y + NODE * 0.36, 'particle_dust', 8, { tint: 0xc9b79a, size: 44, dist: 90, ms: 800, up: 20 });
    await this.wait(700);
    if (!this.alive) return;
    AudioManager.play('map_open');
    cave.setAlpha(1);
    this.tweens.add({ targets: rocks[0], x: -NODE * 0.95, alpha: 0, duration: 700, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: rocks[1], x: NODE * 0.95, alpha: 0, duration: 700, ease: 'Quad.easeOut' });
    await this.wait(450);
    // luciérnagas que salen de la cueva
    for (let i = 0; i < 9; i++) {
      const f = this.img('mapfx_glow', 20, node.x + Phaser.Math.Between(-16, 16), node.y + 14).setTint(0xd4ff5a).setDepth(D.fx);
      this.tweens.add({ targets: f, x: f.x + Phaser.Math.Between(-90, 90), y: f.y - Phaser.Math.Between(60, 150), alpha: 0, delay: i * 60, duration: 1100, ease: 'Sine.easeOut', onComplete: () => f.destroy() });
    }
    await this.wait(800);
  }

  // --- castillo: el banco de nubes se abre ---------------------------------------------------------
  async anim_castle(node, kind) {
    const c = node.c;
    const castle = this.img(kind.texture, NODE, 0, NODE * 0.5 + 34).setOrigin(0.5, 1).setAlpha(0);
    const clouds = [node.cloud || this.img('map_cloud', NODE * 1.1), this.img('map_cloud', NODE, -44, 20).setFlipX(true), this.img('map_cloud', NODE, 44, 24)];
    clouds.forEach((cl) => !cl.parentContainer && cl.setAlpha(0));
    c.addAt(castle, 0);
    clouds.forEach((cl) => !cl.parentContainer && c.add(cl));
    await this.tw({ targets: clouds, alpha: 0.97, duration: 450 });
    AudioManager.play('map_cloud');
    this.rays(node.x, node.y, 0xfff59d);
    this.tweens.add({ targets: castle, alpha: 1, y: NODE * 0.5, duration: 900, ease: 'Sine.easeOut' });
    this.tweens.add({ targets: clouds[0], y: -NODE * 0.9, alpha: 0, duration: 1000, ease: 'Sine.easeIn' });
    this.tweens.add({ targets: clouds[1], x: -NODE * 1.4, alpha: 0, duration: 1100, ease: 'Sine.easeIn' });
    this.tweens.add({ targets: clouds[2], x: NODE * 1.4, alpha: 0, duration: 1100, ease: 'Sine.easeIn' });
    await this.wait(1000);
    if (!this.alive) return;
    this.burst(node.x, node.y - 10, 'particle_spark', 12, { size: 28, dist: 130, ms: 900, up: 30 });
    await this.wait(350);
  }

  // --- puerta: la llave vuela, salta el candado y se abre ---------------------------------------
  async anim_door(node, kind) {
    const c = node.c;
    if (node.cloud) this.tweens.add({ targets: node.cloud, alpha: 0, y: node.cloud.y - 60, duration: 400 });
    const g = this.add.graphics().setAlpha(0);
    this.drawIslet(g, 0, NODE * 0.4, NODE * 1.15, this.landColor(WORLDS[node.worldIndex]));
    const glow = this.img('mapfx_glow', NODE * 1.5, 0, 0).setTint(0xffe082).setAlpha(0);
    const door = this.img(kind.texture, NODE, 0, NODE * 0.42).setOrigin(0.5, 1).setAlpha(0);
    const lock = this.img('icon_locked', 52, 0, 4).setAlpha(0);
    c.add([g, glow, door, lock]);
    await this.tw({ targets: [g, door, lock], alpha: 1, duration: 450 });
    const key = this.img('obj_key', 64, node.x - 240, node.y - (node.up ? -150 : 230)).setDepth(D.fx).setAngle(-40);
    this.burst(key.x, key.y, 'particle_spark', 6, { size: 22, dist: 60, ms: 500 });
    AudioManager.play('whoosh');
    this.tweens.add({ targets: key, angle: 320, duration: 750 });
    await this.tw({ targets: key, x: node.x - 6, y: node.y + 4, duration: 750, ease: 'Quad.easeInOut' });
    if (!this.alive) return;
    AudioManager.play('map_key');
    await this.tw({ targets: key, angle: 410, duration: 320, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: key, alpha: 0, scale: key.scale * 0.5, duration: 300, onComplete: () => key.destroy() });
    this.tweens.add({ targets: lock, y: NODE * 0.5, angle: 70, alpha: 0, duration: 550, ease: 'Quad.easeIn' });
    await this.wait(320);
    const s = door.scaleX;
    this.tweens.add({ targets: door, scaleX: s * 0.72, duration: 240, yoyo: true, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: glow, alpha: 0.9, duration: 300, yoyo: true, hold: 300 });
    this.rays(node.x, node.y, 0xffe082);
    this.burst(node.x, node.y, 'particle_spark', 12, { size: 28, dist: 130, ms: 900 });
    await this.wait(800);
  }

  // --- pasadizo: el suelo se agrieta y aparece la escalera --------------------------------------
  async anim_stairs(node, kind) {
    const c = node.c;
    if (node.cloud) this.tweens.add({ targets: node.cloud, alpha: 0, y: node.cloud.y - 60, duration: 400 });
    const g = this.add.graphics().setAlpha(0);
    this.drawIslet(g, 0, NODE * 0.4, NODE * 1.15, this.landColor(WORLDS[node.worldIndex]));
    const crack = this.img('mapfx_crack', NODE * 0.9, 0, NODE * 0.26);
    const cs = crack.scale;
    crack.setScale(0.05, cs);
    const st = this.img(kind.texture, NODE, 0, NODE * 0.42).setOrigin(0.5, 1).setAlpha(0);
    c.add([g, crack, st]);
    await this.tw({ targets: g, alpha: 1, duration: 350 });
    AudioManager.play('map_rumble');
    this.cameras.main.shake(800, 0.004);
    this.tweens.add({ targets: crack, scaleX: cs, duration: 800, ease: 'Quad.easeOut' });
    for (let i = 0; i < 3; i++) {
      this.burst(node.x + (i - 1) * 34, node.y + NODE * 0.28, 'particle_dust', 4, { tint: 0xc9b79a, size: 40, dist: 60, ms: 650, up: 30 });
      await this.wait(260);
    }
    if (!this.alive) return;
    AudioManager.play('map_open');
    const s = st.scale;
    st.setScale(s * 0.2).setAlpha(1);
    this.tweens.add({ targets: crack, alpha: 0, duration: 350 });
    await this.tw({ targets: st, scale: s, duration: 600, ease: 'Back.easeOut' });
    this.burst(node.x, node.y + 10, 'particle_spark', 10, { size: 26, dist: 110, ms: 800, up: 30 });
    await this.wait(350);
  }

  // --- atajo: aparece un extremo, la línea avanza hasta el otro mundo y aparece el otro extremo ----
  async revealRoute(r) {
    const [ea, eb] = r.ends;
    await this.panTo(r.a.x);
    await this.wait(200);
    AudioManager.play('map_route');
    const pop = (e, p) => {
      e.setVisible(true).setScale(0.1);
      this.ripples(p.x, p.y + NODE * 0.34, 0xe0f7fa);
      this.burst(p.x, p.y, 'particle_spark', 10, { tint: 0xb2ebf2, size: 26, dist: 120, ms: 800 });
      return this.tw({ targets: e, scale: 1, duration: 520, ease: 'Back.easeOut' });
    };
    await pop(ea, r.a);
    if (!this.alive) return;
    Toast.show(this, `¡Nuevo atajo!\n${r.def.name}`, { icon: this.tex('icon_route'), color: 0x1976d2, size: 32, duration: 1900 });
    const pan = this.panTo(r.b.x, 1500);
    const n = 30;
    for (let i = 1; i <= n; i++) {
      this.drawDots(r.g, r.pts, Math.round((r.pts.length * i) / n), 0x80deea, 5);
      if (i % 3 === 0) AudioManager.play('map_step', { pitch: i / 3, minGap: 0 });
      await this.wait(50);
      if (!this.alive) return;
    }
    await pan;
    AudioManager.play('map_splash');
    await pop(eb, r.b);
    if (!this.alive) return;
    r.shown = true;
    this.drawRoute(r, 1);
    AudioManager.play('map_reveal');
    await this.wait(1200);
  }

  // ---------------------------------------------------------------------------
  // Leyenda de indicadores
  // ---------------------------------------------------------------------------
  showLegend() {
    if (this.__modals) return null;
    const m = Modal.open(this, { w: 1060, h: 640, title: 'Leyenda del mapa', ribbonColor: PURPLE });
    const p = m.panel;
    const rows = [
      ['flag', 'Pendiente: todavía quedan niveles por superar'],
      ['check', 'Completado: has vencido al jefe'],
      ['obj_goldstar', '¡Tres estrellas en todo!'],
      ['icon_lock', 'Mundo cerrado: consigue más estrellas'],
      ['icon_secret_level', 'Secreto descubierto: tócalo para jugar'],
      ['hidden', 'Secreto todavía oculto: ¡explora los niveles!'],
      ['map_cloud', 'Secreto con pista: toca la nube'],
      ['icon_route', 'Atajo: tócalo para viajar a otro mundo'],
    ];
    rows.forEach(([icon, text], i) => {
      const x = i < 4 ? -480 : 30;
      const y = -190 + (i % 4) * 92;
      const g = this.add.graphics();
      p.add(g);
      if (icon === 'check') this.drawCheck(g, x + 36, y, 24);
      else if (icon === 'flag') this.drawFlag(g, x + 26, y + 6, 1.05);
      else if (icon === 'hidden') {
        g.fillStyle(COLORS.border, 1).fillCircle(x + 36, y, 29);
        g.fillStyle(0x24345c, 1).fillCircle(x + 36, y, 25);
        p.add(this.add.text(x + 36, y - 1, '?', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '36px', color: '#8FA3D9' }).setOrigin(0.5));
      } else p.add(this.img(icon, 62, x + 36, y));
      p.add(Theme.text(this, x + 84, y, text, { size: 24, color: '#5D3A1A', align: 'left', wrap: 370 }).setOrigin(0, 0.5));
    });
    const found = this.nodes.filter((n) => FOUND[n.state]).length;
    const total = Object.values(SECRET_BY_WORLD).reduce((s, l) => s + (l || []).length, 0);
    const open = this.routes.filter((r) => r.open).length;
    p.add(Theme.text(this, 0, 176, `Secretos encontrados: ${found} de ${total}   ·   Atajos abiertos: ${open} de ${this.routes.length}`, { size: 28, style: 'heading', color: '#7E57C2' }));
    p.add(new Button(this, 0, 252, { text: '¡Entendido!', width: 320, height: 84, color: 'ok', fontSize: 34, onClick: () => m.close() }));
    this.openModal = m;
    return m;
  }

  // ---------------------------------------------------------------------------
  // QA
  // ---------------------------------------------------------------------------
  mapState() {
    // entre escenas (cerrándose o aún sin crear) no hay cámara: se contesta «ocupado» y vacío
    if (!this.cameras || !this.cameras.main || !this.cards) return { busy: true, queue: [], revealed: [], scrollX: 0, contentW: 0, modals: 0, worlds: [], nodes: [], routes: [] };
    return {
      busy: this.busy,
      queue: (this.queue || []).map((q) => q.key),
      revealed: (this.revealed || []).slice(),
      scrollX: Math.round(this.cameras.main.scrollX),
      contentW: this.contentW,
      modals: this.__modals || 0,
      worlds: this.cards.map((c) => ({ id: c.world.id, state: c.state, x: c.x, y: c.y, stars: c.starsText || null, secrets: c.secrets ? { total: c.secrets.total, found: c.secrets.found, done: c.secrets.done } : null })),
      nodes: this.nodes.map((n) => ({ id: n.id, worldId: n.worldId, kind: n.kind, slot: n.slot, state: n.state, shown: n.shown, x: n.x, y: n.y, visible: n.c.list.length > 0, interactive: !!(n.c.input && n.c.input.enabled) })),
      routes: this.routes.map((r) => ({ id: r.id, open: r.open, shown: r.shown, from: r.def.from, to: r.def.to, a: r.a, b: r.b, progress: routeProgress(r.def.unlock) })),
    };
  }
}
