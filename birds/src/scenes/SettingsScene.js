// Ajustes: volumen de música y efectos (se aplican al instante vía EventBus 'settings:changed'),
// dificultad con explicación sencilla, tabla máxima (10 u 12), ver trayectoria, nombre del jugador
// (teclado en pantalla), borrar progreso (con confirmación) y créditos.
import { GAME_W, GAME_H, COLORS, FONTS, DEPTHS } from '../config/constants.js';
import SaveManager from '../core/SaveManager.js';
import AudioManager from '../core/AudioManager.js';
import EventBus from '../core/EventBus.js';
import Theme from '../ui/Theme.js';
import Panel from '../ui/Panel.js';
import Button from '../ui/Button.js';
import Toast from '../ui/Toast.js';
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
    this.newsBtn = new Button(this, 1158, 66, { text: 'Novedades', width: 236, height: 80, color: 'gold', icon: 'icon_star', iconSize: 42, fontSize: 26, onClick: () => Transitions.go(this, 'Menu', { news: 4 }) }).setDepth(DEPTHS.hud);
    this.statsBtn = new Button(this, 1436, 66, { text: 'Estadísticas', width: 288, height: 80, color: 'primary', icon: 'ui_chart', iconSize: 38, fontSize: 26, onClick: () => Transitions.go(this, 'Stats', { back: 'Settings' }) }).setDepth(DEPTHS.hud);

    // ---------- Panel izquierdo: sonido, nombre, créditos, borrar ----------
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
    L(left, -330, -125, 'Efectos');
    this.sfxSlider = new Slider(this, 30, -125, {
      width: 360,
      value: st.sfx,
      color: COLORS.primary,
      onChange: (v) => setSetting((s) => (s.sfx = v)),
      onRelease: () => AudioManager.play('coin'),
    });
    left.add(this.sfxSlider);

    H(left, -330, -30, 'Tu nombre');
    const nb = this.add.graphics();
    nb.fillStyle(COLORS.border, 1).fillRoundedRect(-334, 14, 408, 84, 22);
    nb.fillStyle(0xffffff, 1).fillRoundedRect(-330, 18, 400, 76, 19);
    left.add(nb);
    this.nameText = this.add.text(-130, 55, '', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '38px', color: '#2B2D42' }).setOrigin(0.5);
    left.add(this.nameText);
    this.refreshName();
    this.nameBtn = new Button(this, 210, 56, { text: 'Cambiar', width: 220, height: 84, color: 'blue', fontSize: 32, onClick: () => this.editName() });
    this.nameBtn.destroy(); // [web] el nombre es el de la cuenta

    this.creditsBtn = new Button(this, -170, 210, { text: 'Créditos', width: 300, height: 90, color: 'purple', fontSize: 34, icon: 'icon_star', iconSize: 46, onClick: () => this.showCredits() });
    left.add(this.creditsBtn);
    this.resetBtn = new Button(this, 170, 210, { text: 'Borrar progreso', width: 330, height: 90, color: 'bad', fontSize: 30, onClick: () => this.confirmReset() });
    left.add(this.resetBtn);

    // 3.0 (agente events): eventos aleatorios de nivel (tormentas, cofres sorpresa…). settings.randomEvents
    // === false apaga SOLO el sorteo; los eventos que un nivel programa siguen. Por defecto, activados.
    left.add(this.add.text(-330, 300, 'Sorpresas en los niveles', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '30px', color: '#2B2D42' }).setOrigin(0, 0.5));
    this.eventsToggle = new Toggle(this, 250, 300, { value: st.randomEvents !== false, onChange: (v) => setSetting((s) => (s.randomEvents = v)) });
    left.add(this.eventsToggle);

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

  refreshName() {
    const s = SaveManager.get();
    const name = s.settings.playerName || s.player.name || 'Jugador';
    this.nameText.setText(name);
    this.nameText.setScale(this.nameText.width > 380 ? 380 / this.nameText.width : 1);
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

  editName() {
    const s = SaveManager.get();
    Modal.keyboard(this, {
      title: 'Escribe tu nombre',
      value: s.settings.playerName || s.player.name || '',
      maxLength: 12,
      onDone: (v) => {
        if (!v) return;
        SaveManager.update((sv) => {
          sv.player.name = v;
          sv.settings.playerName = v;
        });
        EventBus.emit('settings:changed', SaveManager.getSettings());
        this.refreshName();
        Toast.show(this, `¡Hola, ${v}!`, { icon: 'icon_heart', color: COLORS.ok });
      },
    });
  }

  confirmReset() {
    Modal.confirm(this, {
      title: '¿Borrar progreso?',
      text: 'Se borrarán tus estrellas, monedas, pájaros y logros. ¡No se puede deshacer!',
      icon: 'icon_chest',
      yesText: 'Sí, borrar',
      noText: 'No',
      onYes: () => {
        // se conservan los ajustes (volumen, dificultad, nombre)
        const keep = { ...SaveManager.getSettings() };
        SaveManager.reset();
        SaveManager.update((s) => {
          s.settings = { ...s.settings, ...keep };
          s.player.name = keep.playerName || s.player.name;
        });
        EventBus.emit('settings:changed', SaveManager.getSettings());
        EventBus.emit('coins:changed', { coins: 0 });
        EventBus.emit('xp:changed', { xp: 0, level: 1 });
        Toast.show(this, 'Progreso borrado. ¡A empezar de nuevo!', { icon: 'icon_star', color: COLORS.primary });
      },
    });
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
