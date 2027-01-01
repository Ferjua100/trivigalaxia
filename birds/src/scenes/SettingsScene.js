// Ajustes: volumen de música y efectos (se aplican al instante vía EventBus 'settings:changed'),
// dificultad con explicación sencilla, tabla máxima (10 u 12), ver trayectoria, sorpresas y créditos.
// [web] El nombre es el de la cuenta, y la partida se guarda en ella: aquí no se cambian.
import { GAME_W, GAME_H, COLORS, FONTS, DEPTHS } from '../config/constants.js';
import SaveManager from '../core/SaveManager.js';
import AudioManager from '../core/AudioManager.js';
import EventBus from '../core/EventBus.js';
import Theme from '../ui/Theme.js';
import Panel from '../ui/Panel.js';
import Button from '../ui/Button.js';
import Transitions from '../ui/Transitions.js';
import TopBar, { fitImage } from '../ui/TopBar.js';
import Slider from '../ui/Slider.js';
import Toggle, { Segmented } from '../ui/Toggle.js';
import Modal from '../ui/Modal.js';
import { ensureMenuIcons } from './MenuScene.js'; // 4.0: icono de la gráfica

export const DIFFICULTIES = [
  { value: 'facil', label: 'Fácil', color: COLORS.ok, text: 'Solo las tablas de cada nivel, sin prisa. ¡Perfecto para empezar!' },
  { value: 'medio', label: 'Medio', color: COLORS.blue, text: 'Las tablas del nivel y, a veces, repaso de las tablas que ya conoces.' },
  { value: 'dificil', label: 'Difícil', color: COLORS.primary, text: 'Las tablas del nivel mezcladas con todas las demás, hasta tu tabla máxima. ¡Un buen reto!' },
  {
    value: 'experto',
    label: 'Experto',
    color: COLORS.bad,
    text: 'Como Difícil, pero con reloj: tienes 8 segundos por pregunta. ¡Para campeones!',
  },
];

/** Guarda un cambio de ajustes y avisa al resto del juego (AudioManager, GameScene...) */
function setSetting(fn) {
  SaveManager.update((s) => fn(s.settings, s));
  EventBus.emit('settings:changed', SaveManager.getSettings());
}

export default class SettingsScene extends Phaser.Scene {
  constructor() {
    super('Settings');
  }

  create() {
    const st = SaveManager.getSettings();
    // fondo
    const g = this.add.graphics();
    g.fillGradientStyle(0x4fc3f7, 0x4fc3f7, 0xb3e5fc, 0xb3e5fc, 1);
    g.fillRect(0, 0, GAME_W, GAME_H);
    if (this.textures.exists('title_art')) {
      const bg = this.add.image(GAME_W / 2, GAME_H / 2, 'title_art').setAlpha(0.45);
      bg.setScale(Math.max(GAME_W / bg.width, GAME_H / bg.height));
    }
    new TopBar(this, { title: 'Ajustes', back: 'Menu' });
    // 4.0 (menú): lo que antes tenía botón propio en el menú principal vive ahora aquí
    ensureMenuIcons(this);
    this.newsBtn = new Button(this, 1450, 66, { text: 'Novedades', width: 260, height: 80, color: 'gold', icon: 'icon_star', iconSize: 42, fontSize: 26, onClick: () => Transitions.go(this, 'Menu', { news: 4 }) }).setDepth(DEPTHS.hud);

    // ---------- Panel izquierdo: sonido, sorpresas y créditos ----------
    const left = new Panel(this, 410, 515, 740, 690);
    const H = (p, x, y, s, size = 38) => p.add(this.add.text(x, y, s, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: `${size}px`, color: '#FF8A00', stroke: '#5D3A1A', strokeThickness: 5 }).setOrigin(0, 0.5));
    const L = (p, x, y, s) => p.add(this.add.text(x, y, s, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '30px', color: '#2B2D42' }).setOrigin(0, 0.5));

    H(left, -330, -290, 'Sonido');
    L(left, -330, -215, 'Música');
    this.musicSlider = new Slider(this, 30, -215, {
      width: 360,
      value: st.music,
      color: COLORS.blue,
      onChange: (v) => setSetting((s) => (s.music = v)),
    });
    left.add(this.musicSlider);
    L(left, -330, -110, 'Efectos');
    this.sfxSlider = new Slider(this, 30, -110, {
      width: 360,
      value: st.sfx,
      color: COLORS.primary,
      onChange: (v) => setSetting((s) => (s.sfx = v)),
      onRelease: () => AudioManager.play('coin'),
    });
    left.add(this.sfxSlider);

    // 3.0 (agente events): eventos aleatorios de nivel (tormentas, cofres sorpresa…). settings.randomEvents
    // === false apaga SOLO el sorteo; los eventos que un nivel programa siguen. Por defecto, activados.
    H(left, -330, 10, 'Sorpresas en los niveles');
    left.add(this.add.text(-330, 68, 'Tormentas, meteoritos y visitas que no te esperas.', { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '24px', color: '#7a5a3a' }).setOrigin(0, 0.5));
    this.eventsToggle = new Toggle(this, 250, 10, { value: st.randomEvents !== false, onChange: (v) => setSetting((s) => (s.randomEvents = v)) });
    left.add(this.eventsToggle);

    this.creditsBtn = new Button(this, 0, 225, { text: 'Créditos', width: 420, height: 96, color: 'purple', fontSize: 36, icon: 'icon_star', iconSize: 48, onClick: () => this.showCredits() });
    left.add(this.creditsBtn);

    // ---------- Panel derecho: dificultad, tabla máxima, trayectoria ----------
    const right = new Panel(this, 1190, 515, 740, 690);
    H(right, -330, -290, 'Dificultad');
    this.diffSeg = new Segmented(this, 0, -205, {
      options: DIFFICULTIES.map((d) => ({ value: d.value, label: d.label, color: d.color })),
      value: st.difficulty,
      itemWidth: 158,
      itemHeight: 76,
      gap: 14,
      fontSize: 32,
      onChange: (v) => {
        setSetting((s) => (s.difficulty = v));
        this.refreshDiff();
      },
    });
    right.add(this.diffSeg);
    // caja de explicación
    const eb = this.add.graphics();
    eb.fillStyle(0xf3e6cc, 1).fillRoundedRect(-330, -140, 660, 150, 22);
    right.add(eb);
    this.diffIcon = this.add.image(-270, -65, 'icon_bolt');
    right.add(this.diffIcon);
    this.diffText = this.add.text(-210, -65, '', {
      fontFamily: FONTS.body,
      fontStyle: 'bold',
      fontSize: '29px',
      color: '#5D3A1A',
      wordWrap: { width: 520, useAdvancedWrap: true },
      lineSpacing: -4,
    });
    this.diffText.setOrigin(0, 0.5);
    right.add(this.diffText);
    this.refreshDiff();

    H(right, -330, 80, 'Tabla más alta');
    this.tableSeg = new Segmented(this, 195, 72, {
      options: [
        { value: 10, label: 'del 10', color: COLORS.blue },
        { value: 12, label: 'del 12', color: COLORS.enemy },
      ],
      value: st.maxTable === 12 ? 12 : 10,
      itemWidth: 150,
      itemHeight: 70,
      fontSize: 30,
      onChange: (v) => setSetting((s) => (s.maxTable = v)),
    });
    right.add(this.tableSeg);
    right.add(this.add.text(-330, 150, 'Con la del 12 también salen las tablas del 11 y del 12.', { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '24px', color: '#7a5a3a' }).setOrigin(0, 0.5));

    H(right, -330, 225, 'Ver trayectoria');
    right.add(this.add.text(-330, 275, 'Puntitos que enseñan por dónde volará el pájaro.', { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '24px', color: '#7a5a3a' }).setOrigin(0, 0.5));
    this.trajToggle = new Toggle(this, 250, 225, { value: st.showTrajectory !== false, onChange: (v) => setSetting((s) => (s.showTrajectory = v)) });
    right.add(this.trajToggle);

    [left, right].forEach((p, i) => {
      p.list.forEach((ch) => ch.setScrollFactor && ch.setScrollFactor(0));
      p.popIn(100 + i * 120);
    });

    Transitions.enter(this);
    AudioManager.playMusic('menu');
  }

  refreshDiff() {
    const v = SaveManager.getSettings().difficulty;
    const d = DIFFICULTIES.find((x) => x.value === v) || DIFFICULTIES[0];
    this.diffText.setText(d.text);
    const icon = { facil: 'icon_heart', medio: 'icon_star', dificil: 'icon_trophy', experto: 'icon_bolt' }[d.value];
    if (this.textures.exists(icon)) {
      this.diffIcon.setTexture(icon);
      fitImage(this.diffIcon, 70);
    }
  }

  showCredits() {
    const m = Modal.open(this, { w: 1000, h: 620, title: 'Créditos', ribbonColor: 0x9c6ade });
    const lines = [
      ['MULTIPLICA BIRDS', 'Un juego para aprender las tablas de multiplicar a tirachinazos.'],
      ['Arte', 'Pájaros, gremlins, iconos y fondos de los mundos generados con Higgsfield.'],
      ['Música y sonidos', 'Creados por código, nota a nota, con WebAudio.'],
      ['Motor del juego', 'Phaser 3 con física Matter.js.'],
      ['Letras', 'Fredoka y Baloo 2 (Google Fonts).'],
    ];
    let y = -200;
    lines.forEach(([h, t], i) => {
      m.panel.add(this.add.text(0, y, h, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: i === 0 ? '40px' : '30px', color: '#FF8A00', stroke: '#5D3A1A', strokeThickness: 4 }).setOrigin(0.5));
      m.panel.add(Theme.text(this, 0, y + 38, t, { size: 26, color: '#5D3A1A', wrap: 860 }));
      y += 86;
    });
    const close = new Button(this, 0, 240, { text: 'Cerrar', width: 280, height: 86, color: 'ok', fontSize: 36, onClick: () => m.close() });
    m.panel.add(close);
    m.panel.list.forEach((ch) => ch.setScrollFactor && ch.setScrollFactor(0));
  }
}
