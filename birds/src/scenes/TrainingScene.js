// Escena 'Training': elige entre
//  - "Entrenamiento": práctica centrada en UNA tabla (pulsar la tabla y empezar).
//  - "Modo libre": sin presión (sin cuenta atrás, sin estrellas, pájaros sin fin); se eligen
//    las tablas que se quieren mezclar y se pulsa "¡A jugar!".
// Los botones 1..12 se colorean según el dominio de cada tabla (StatsTracker).
// Arranca Game con {mode:'training', table} o {mode:'free', tables:[...]}.

import AssetLoader from '../core/AssetLoader.js';
import { GAME_W, GAME_H, COLORS, FONTS } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import Theme from '../ui/Theme.js';
import Button from '../ui/Button.js';
import Toast from '../ui/Toast.js';
import TopBar from '../ui/TopBar.js';
import Transitions from '../ui/Transitions.js';
import Exploration from '../progression/Exploration.js'; // 3.0 (pickups): fondos alternativos
import StatsTracker, { MASTERY, fmtPct } from '../stats/StatsTracker.js';

const COLS = 6;
const BTN_W = 200;
const BTN_H = 150;
const GAP_X = 30;
const GRID_Y = [395, 600];

export default class TrainingScene extends Phaser.Scene {
  constructor() {
    super('Training');
  }

  init(data = {}) {
    this.mode = data.mode === 'free' ? 'free' : 'training';
    this.lastTable = Number.isInteger(data.table) ? data.table : null;
    this.selected = new Set(Array.isArray(data.tables) && data.tables.length ? data.tables : []);
  }

  /** INTEGRACIÓN 3.0 (carga perezosa): el fondo alternativo elegido en el Álbum, si lo hay */
  preload() {
    try {
      AssetLoader.queue(this, [Exploration.backgroundKey()]);
    } catch (e) {
      /* sin fondo alternativo */
    }
  }

  create() {
    this.drawBackground();
    new TopBar(this, { title: 'Entrenar', back: 'Menu', ribbonColor: 0x26c6b0 });

    this.mastery = StatsTracker.tableMastery(undefined, StatsTracker.DISPLAY_TABLES);
    // selección inicial del modo libre: tablas en progreso / a reforzar (o 2..5)
    if (!this.selected.size) {
      const pick = this.mastery.filter((t) => t.status === 'refuerzo' || t.status === 'progreso').map((t) => t.table);
      (pick.length ? pick.slice(0, 4) : [2, 3, 4, 5]).forEach((t) => this.selected.add(t));
    }

    // selector de modo (dos pestañas grandes)
    this.modeBtns = {
      training: new Button(this, GAME_W / 2 - 250, 175, {
        text: 'Entrenamiento',
        width: 460,
        height: 96,
        color: 'teal',
        icon: 'icon_slingshot',
        iconSize: 60,
        fontSize: 38,
        onClick: () => this.setMode('training'),
      }),
      free: new Button(this, GAME_W / 2 + 250, 175, {
        text: 'Modo libre',
        width: 460,
        height: 96,
        color: 'purple',
        icon: 'icon_heart',
        iconSize: 56,
        fontSize: 38,
        onClick: () => this.setMode('free'),
      }),
    };
    this.modeRing = this.add.graphics();
    this.help = Theme.text(this, GAME_W / 2, 268, '', { size: 30, style: 'heading', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 7 });

    this.makeGrid();
    this.makeFooter();
    this.setMode(this.mode, true);

    Transitions.enter(this);
    AudioManager.playMusic('menu');
  }

  drawBackground() {
    const g = this.add.graphics();
    g.fillGradientStyle(0x4fc3f7, 0x4fc3f7, 0xb3e5fc, 0xb3e5fc, 1);
    g.fillRect(0, 0, GAME_W, GAME_H);
    const alt = Exploration.backgroundKey(); // 3.0 (pickups): fondo alternativo elegido en el Álbum
    const key = alt && this.textures.exists(alt) ? alt : this.textures.exists('bg_world1') ? 'bg_world1' : 'title_art';
    if (this.textures.exists(key)) {
      const bg = this.add.image(GAME_W / 2, GAME_H / 2, key).setAlpha(0.55);
      bg.setScale(Math.max(GAME_W / bg.width, GAME_H / bg.height));
    }
    this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x0b1630, 0.25);
    // panel crema detrás de la cuadrícula
    const p = this.add.graphics();
    Theme.drawPanel(p, 120, 300, GAME_W - 240, 470, { radius: 34 });
  }

  /** Cuadrícula 6×2 de tablas 1..12 coloreadas por dominio */
  makeGrid() {
    this.cells = [];
    const totalW = COLS * BTN_W + (COLS - 1) * GAP_X;
    for (let t = 1; t <= 12; t++) {
      const i = t - 1;
      const x = GAME_W / 2 - totalW / 2 + BTN_W / 2 + (i % COLS) * (BTN_W + GAP_X);
      const y = GRID_Y[Math.floor(i / COLS)];
      const m = this.mastery[i];
      const st = MASTERY[m.status];
      // anillo de selección (modo libre)
      const ring = this.add.graphics();
      ring.fillStyle(COLORS.gold, 1).fillRoundedRect(x - BTN_W / 2 - 10, y - BTN_H / 2 - 10, BTN_W + 20, BTN_H + 30, 34);
      ring.lineStyle(5, COLORS.border, 1).strokeRoundedRect(x - BTN_W / 2 - 10, y - BTN_H / 2 - 10, BTN_W + 20, BTN_H + 30, 34);
      const btn = new Button(this, x, y, {
        text: `×${t}`,
        width: BTN_W,
        height: BTN_H,
        color: [st.color, st.dark],
        fontSize: 72,
        onClick: () => this.onTable(t),
      });
      btn.label.y -= 14;
      // texto pequeño dentro del botón: estado de dominio + % de aciertos
      const info = m.total ? `${st.label === 'Necesita refuerzo' ? 'Reforzar' : st.label} · ${fmtPct(m.accuracy)}` : 'Sin practicar';
      const sub = this.add
        .text(0, 44, info, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '24px', color: '#FFFFFF', stroke: Phaser.Display.Color.IntegerToColor(st.dark).rgba, strokeThickness: 5 })
        .setOrigin(0.5);
      btn.inner.add(sub);
      // marca "elegida" (modo libre)
      const check = this.add.image(x + BTN_W / 2 - 18, y - BTN_H / 2 + 14, 'icon_star').setDepth(5);
      check.setScale(52 / Math.max(check.width, check.height));
      this.cells.push({ t, btn, ring, check, m });
      // entrada escalonada
      btn.setScale(0);
      this.tweens.add({ targets: btn, scale: 1, duration: 320, delay: 120 + i * 35, ease: 'Back.easeOut' });
    }
  }

  makeFooter() {
    // leyenda de colores
    const items = ['dominada', 'progreso', 'refuerzo', 'sin_datos'];
    const legend = this.add.container(GAME_W / 2, 730);
    let x = -560;
    items.forEach((id) => {
      const st = MASTERY[id];
      const g = this.add.graphics();
      g.fillStyle(COLORS.border, 1).fillRoundedRect(x - 3, -17, 40, 34, 10);
      g.fillStyle(st.color, 1).fillRoundedRect(x, -14, 34, 28, 8);
      legend.add(g);
      const t = this.add.text(x + 46, 0, st.label, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '26px', color: '#5D3A1A' }).setOrigin(0, 0.5);
      legend.add(t);
      x += 46 + t.width + 50;
    });
    // centrar la leyenda: su borde izquierdo local es -560 y su ancho total (x - 50) + 560
    legend.x = GAME_W / 2 - (x - 50 + 560) / 2 + 560;

    // controles del modo libre
    this.freeControls = this.add.container(0, 0);
    const all = new Button(this, 330, 835, { text: 'Todas', width: 220, height: 80, color: 'blue', fontSize: 32, onClick: () => this.selectAll(true) });
    const none = new Button(this, 580, 835, { text: 'Ninguna', width: 220, height: 80, color: 'grey', fontSize: 32, onClick: () => this.selectAll(false) });
    this.playBtn = new Button(this, GAME_W - 360, 830, { text: '¡A jugar!', width: 400, height: 100, color: 'ok', drawIcon: 'play', fontSize: 44, onClick: () => this.startFree() });
    this.countText = Theme.text(this, 940, 835, '', { size: 30, style: 'heading', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 7 });
    this.freeControls.add([all, none, this.playBtn, this.countText]);
    this.tweens.add({ targets: this.playBtn, scale: 1.05, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // pista del modo entrenamiento
    this.trainHint = Theme.text(this, GAME_W / 2, 835, 'Toca una tabla para empezar a practicarla', { size: 34, style: 'heading', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 8 });
  }

  setMode(mode, silent = false) {
    this.mode = mode;
    const isFree = mode === 'free';
    // anillo dorado alrededor del modo elegido
    const b = this.modeBtns[mode];
    this.modeRing.clear();
    this.modeRing.lineStyle(8, COLORS.gold, 1).strokeRoundedRect(b.x - b.w / 2 - 12, b.y - b.h / 2 - 12, b.w + 24, b.h + 34, 40);
    this.modeBtns.training.setAlpha(isFree ? 0.75 : 1);
    this.modeBtns.free.setAlpha(isFree ? 1 : 0.75);
    this.help.setText(isFree ? 'Sin reloj y sin estrellas: elige las tablas que quieras mezclar' : 'Elige una tabla y practícala con pájaros sin fin');
    this.freeControls.setVisible(isFree);
    this.trainHint.setVisible(!isFree);
    this.refreshSelection();
    if (!silent) AudioManager.play('click');
  }

  refreshSelection() {
    const isFree = this.mode === 'free';
    for (const c of this.cells) {
      const on = isFree && this.selected.has(c.t);
      c.ring.setVisible(on);
      c.check.setVisible(on);
      c.btn.setAlpha(isFree && !on ? 0.7 : 1);
    }
    const n = this.selected.size;
    this.countText.setText(n === 1 ? '1 tabla elegida' : `${n} tablas elegidas`);
    this.playBtn.setEnabled(n > 0);
  }

  onTable(t) {
    if (this.mode === 'training') {
      Transitions.go(this, 'Game', { mode: 'training', table: t, worldId: 1, levelIndex: 0 });
      return;
    }
    if (this.selected.has(t)) this.selected.delete(t);
    else this.selected.add(t);
    this.refreshSelection();
  }

  selectAll(on) {
    this.selected = new Set(on ? Array.from({ length: 12 }, (_, i) => i + 1) : []);
    this.refreshSelection();
  }

  startFree() {
    if (!this.selected.size) {
      Toast.show(this, 'Elige al menos una tabla', { color: COLORS.bad });
      return;
    }
    const tables = [...this.selected].sort((a, b) => a - b);
    Transitions.go(this, 'Game', { mode: 'free', tables, worldId: 1, levelIndex: 0 });
  }
}
