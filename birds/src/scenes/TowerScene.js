// TORRE DEL CAOS ('Tower'). Dueño: agente `tower-survival`.
// Tres vistas según `init({view, summary})`:
//   (sin view)  vestíbulo: récords, reglas, hitos y el piso que toca (con sus modificadores) → empezar / continuar
//   'floor'     entre pisos: resumen del piso superado, recompensas y el piso siguiente → subir o guardar y salir
//   'end'       fin de la carrera (derrota): resumen completo → nueva carrera o volver
// Datos: progression/Tower.js (modo 'tower'). También exporta ayudas de dibujo que reutiliza SurvivalScene.
import { GAME_W, GAME_H, COLORS } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import SaveManager from '../core/SaveManager.js';
import Tower from '../progression/Tower.js';
import Chests from '../progression/Chests.js';
import TopBar from '../ui/TopBar.js';
import Button from '../ui/Button.js';
import Theme from '../ui/Theme.js';
import Transitions from '../ui/Transitions.js';
import { lazyBg, sceneBg, card, pic, fmtTime } from '../ui/V4Kit.js';

const INK = '#2B2D42';
const BROWN = '#5D3A1A';

/** Texto alineado a la izquierda (Theme.text centra por defecto) */
export function label(scene, x, y, str, o = {}) {
  return Theme.text(scene, x, y, str, { size: 26, color: BROWN, align: 'left', ...o }).setOrigin(o.ox ?? 0, 0.5);
}

/** Fila «nombre ........ valor» */
export function statRow(scene, x, y, w, name, value, o = {}) {
  label(scene, x, y, name, { size: o.size || 25 });
  return Theme.text(scene, x + w, y, String(value), { size: o.size || 27, style: 'heading', color: o.color || INK }).setOrigin(1, 0.5);
}

/** Título de tarjeta con su franja */
export function cardTitle(scene, x, y, w, str, color = 0x6a3fd1) {
  const g = scene.add.graphics();
  g.fillStyle(color, 1).fillRoundedRect(x - w / 2 + 14, y - 24, w - 28, 48, 16);
  g.fillStyle(0xffffff, 0.18).fillRoundedRect(x - w / 2 + 22, y - 20, w - 44, 12, 6);
  return Theme.text(scene, x, y - 2, str, { size: 28, style: 'heading', color: '#FFFFFF', stroke: '#2B2D42', strokeThickness: 5 });
}

/** Fila de cofres ganados: imagen pequeña + cantidad. counts = {tier: n} */
export function chestRow(scene, x, y, counts, { size = 54, gap = 104, empty = 'Ninguno todavía' } = {}) {
  const tiers = Chests.TIERS.filter((t) => (counts || {})[t] > 0);
  if (!tiers.length) return label(scene, x, y, empty, { size: 22, color: '#8A5A2B' });
  tiers.forEach((t, i) => {
    pic(scene, x + size / 2 + i * gap, y, `${Chests.TIER_INFO[t].texture}_closed`, size);
    Theme.text(scene, x + size + 6 + i * gap, y + 4, `×${counts[t]}`, { size: 24, style: 'heading', color: INK }).setOrigin(0, 0.5);
  });
  return null;
}

/** «Tablas del 2 al 9» o «Tablas del 2, 3, 4, 5 y 10» (si no son seguidas) */
export function tablesText(tables) {
  const t = (tables || []).slice().sort((a, b) => a - b);
  if (!t.length) return 'Todas las tablas';
  const run = t.every((n, i) => i === 0 || n === t[i - 1] + 1);
  if (run && t.length > 2) return `Tablas del ${t[0]} al ${t[t.length - 1]}`;
  return `Tablas del ${t.slice(0, -1).join(', ')} y ${t[t.length - 1]}`;
}

/** Sello «¡Nuevo récord!» */
export function recordBadge(scene, x, y, text = '¡Nuevo récord!') {
  const t = Theme.text(scene, x, y, text, { size: 34, style: 'heading', color: '#FFFFFF', stroke: '#B71C1C', strokeThickness: 8 }).setAngle(-6);
  scene.tweens.add({ targets: t, scale: 1.12, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return t;
}

export default class TowerScene extends Phaser.Scene {
  constructor() {
    super('Tower');
  }

  init(data = {}) {
    this.view = data.view === 'floor' || data.view === 'end' ? data.view : 'lobby';
    this.summary = data.summary || null;
  }

  preload() {
    lazyBg(this, ['bg_tower_a', 'bg_tower_b']);
  }

  create() {
    const cur = Tower.current();
    sceneBg(this, this.view === 'lobby' || !cur || (cur.floor - 1) % 20 < 10 ? 'bg_tower_a' : 'bg_tower_b', { dim: 0.5 });
    this.topBar = new TopBar(this, { title: 'Torre del Caos', back: this.view === 'lobby' ? 'EndgameHub' : () => Transitions.go(this, 'Tower', {}), ribbonColor: 0x6a3fd1, coins: SaveManager.get().player.coins });
    if (this.view === 'floor' && this.summary && cur) this.floorView(cur);
    else if (this.view === 'end' && this.summary) this.endView();
    else this.lobby(cur);
    Transitions.enter(this);
    AudioManager.playMusic(AudioManager.hasMusic('tower') ? 'tower' : 'menu');
  }

  // ---------------------------------------------------------------- vestíbulo
  lobby(cur) {
    const r = Tower.records();
    // récords
    card(this, 300, 505, 500, 690);
    cardTitle(this, 300, 196, 500, 'Tus récords');
    pic(this, 150, 300, 'mode_tower', 150);
    Theme.text(this, 370, 262, 'Mejor piso', { size: 26, color: BROWN });
    Theme.text(this, 370, 322, `${r.bestFloor}`, { size: 84, style: 'heading', color: '#6A3FD1', stroke: '#FFFFFF', strokeThickness: 6 });
    const rows = [
      ['Tiempo del récord', r.bestTime ? fmtTime(r.bestTime) : 'Sin marcar'],
      ['Carreras jugadas', r.runs],
      ['Pisos superados', r.floors],
      ['Enemigos derrotados', r.kills],
      ['Monedas ganadas', r.coins],
    ];
    rows.forEach(([n, v], i) => statRow(this, 80, 418 + i * 44, 440, n, v));
    label(this, 80, 418 + rows.length * 44 + 14, 'Cofres conseguidos', { size: 25 });
    chestRow(this, 80, 418 + rows.length * 44 + 70, r.rewards);
    if (r.lastRun) label(this, 80, 762, `Última carrera: piso ${r.lastRun.floor} · ${r.lastRun.kills} enemigos`, { size: 21, color: '#8A5A2B' });
    if (Chests.count() > 0) new Button(this, 300, 812, { text: `Abrir cofres (${Chests.count()})`, width: 320, height: 54, fontSize: 23, color: 'gold', onClick: () => Transitions.go(this, 'ChestOpen', { back: 'Tower', backData: {} }) });

    // piso que toca
    // carrera nueva: la semilla se elige YA para que el piso anunciado sea el que se va a jugar
    const newSeed = Math.floor(Math.random() * 1e6) + 1;
    const info = Tower.info(cur ? cur.floor : 1, cur ? cur.seed : newSeed);
    this.floorCard(800, 440, info, cur ? 'Tu carrera continúa' : 'Primer piso');
    new Button(this, 800, 706, { text: cur ? `Continuar: piso ${cur.floor}` : 'Empezar a subir', width: 430, height: 92, fontSize: 34, color: 'ok', drawIcon: 'play', onClick: () => Tower.start(this, cur ? {} : { seed: newSeed }) });
    if (cur) {
      Theme.text(this, 800, 772, `Llevas ${cur.floors || 0} ${cur.floors === 1 ? 'piso' : 'pisos'} · ${cur.kills || 0} enemigos · ${fmtTime(cur.timeMs)}`, { size: 22, color: '#FFFFFF', stroke: '#2B2D42', strokeThickness: 5 });
      new Button(this, 800, 826, { text: 'Abandonar la carrera', width: 330, height: 56, fontSize: 23, color: 'grey', onClick: () => this.confirmAbandon() });
    } else Theme.text(this, 800, 776, 'Tu carrera se guarda sola: puedes salir\ny seguir subiendo otro día.', { size: 23, color: '#FFFFFF', stroke: '#2B2D42', strokeThickness: 5 });

    // reglas e hitos
    card(this, 1310, 505, 480, 690);
    cardTitle(this, 1310, 196, 480, 'Cómo funciona');
    const rules = ['Cada piso es distinto: otra estructura,\notros enemigos y sus modificadores.', 'Cada 5 pisos, un élite. Cada 10, un jefe.\nCada 20, un jefe legendario.', 'Si te quedas sin pájaros, la carrera\ntermina. ¡Intenta batir tu récord!'];
    rules.forEach((t, i) => {
      this.add.circle(1100, 258 + i * 74, 8, 0x6a3fd1).setStrokeStyle(3, 0x2b2d42);
      label(this, 1120, 258 + i * 74, t, { size: 21 });
    });
    cardTitle(this, 1310, 478, 440, 'Hitos con premio único', 0xd99a10);
    Tower.MILESTONES.forEach((m, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 1092 + col * 222;
      const y = 540 + row * 74;
      const done = !!r.milestones[m.floor];
      const g = this.add.graphics();
      g.fillStyle(done ? 0xd9f2dd : 0xf3e6cb, 1).fillRoundedRect(x, y - 30, 208, 62, 14);
      g.lineStyle(3, done ? 0x1e9e54 : 0xb89a6a, 1).strokeRoundedRect(x, y - 30, 208, 62, 14);
      Theme.text(this, x + 34, y, `${m.floor}`, { size: 30, style: 'heading', color: done ? '#1E9E54' : '#6A3FD1' });
      if (m.chest) pic(this, x + 86, y, `${Chests.TIER_INFO[m.chest].texture}_closed`, 44);
      Theme.text(this, x + (m.chest ? 150 : 124), y, `+${m.coins}`, { size: 22, style: 'heading', color: '#B8860B' });
      if (done) pic(this, x + 196, y - 22, 'tw_check', 30);
    });
  }

  /** Tarjeta de un piso: tipo, estructura, enemigos y modificadores (se anuncia ANTES de empezar) */
  floorCard(x, y, info, kicker) {
    const W = 480;
    const H = 440;
    card(this, x, y, W, H);
    const col = info.kind === 'legendBoss' ? 0xc2185b : info.kind === 'boss' ? 0xd84315 : info.kind === 'elite' ? 0xd99a10 : 0x6a3fd1;
    cardTitle(this, x, y - H / 2 + 46, W, kicker, col);
    Theme.text(this, x, y - H / 2 + 112, `Piso ${info.floor}`, { size: 54, style: 'heading', color: INK });
    const sub = info.kind === 'normal' ? info.archetypeName : info.label;
    Theme.text(this, x, y - H / 2 + 162, sub, { size: 25, color: BROWN, wrap: W - 50 });
    const facts = [];
    if (info.kind !== 'boss' && info.kind !== 'legendBoss') {
      if (info.kind === 'elite') facts.push(info.archetypeName);
      if (info.worldNames.length) facts.push(`Enemigos ${info.worldNames.join(' y ')}`);
    }
    facts.push(`${tablesText(info.tables)}${info.hidden > 0 ? ' y factor oculto' : ''}`);
    Theme.text(this, x, y - H / 2 + 206, facts.join('\n'), { size: 20, color: '#8A5A2B', wrap: W - 50 });
    const top = y - H / 2 + 262;
    const mods = info.modifiers;
    if (!mods.length) {
      Theme.text(this, x, top + 52, info.kind === 'normal' ? 'Sin modificadores: piso de calentamiento.' : 'Sin modificadores: el jefe ya es bastante reto.', { size: 22, color: BROWN, wrap: W - 60 });
    } else {
      mods.forEach((m, i) => {
        const my = top + 22 + i * 86;
        const g = this.add.graphics();
        g.fillStyle(0xf3e6cb, 1).fillRoundedRect(x - W / 2 + 24, my - 38, W - 48, 78, 14);
        const ic = pic(this, x - W / 2 + 66, my, m.icon, 62);
        if (m.id === 'wind' && info.wind < 0) ic.setFlipX(true);
        label(this, x - W / 2 + 108, my - 20, m.id === 'wind' ? `${m.name} ${info.wind < 0 ? 'en contra' : 'a favor'}` : m.name, { size: 24, style: 'heading', color: INK });
        label(this, x - W / 2 + 108, my + 14, m.desc, { size: 16, wrap: W - 150 });
      });
    }
    if (info.reward || info.milestone) {
      const t = info.reward ? Chests.TIER_INFO[info.reward] : null;
      const txt = [t ? `Premio: ${t.name.toLowerCase()}` : '', info.milestone ? `Hito: +${info.milestone.coins} monedas` : ''].filter(Boolean).join(' · ');
      Theme.text(this, x, y + H / 2 - 22, txt, { size: 20, style: 'heading', color: '#B8860B' });
    }
  }

  confirmAbandon() {
    if (this.confirm) return;
    const root = this.add.container(0, 0).setDepth(500);
    this.confirm = root;
    root.add(this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x0b1630, 0.6).setInteractive());
    const g = this.add.graphics();
    Theme.drawPanel(g, GAME_W / 2 - 330, GAME_H / 2 - 170, 660, 340, {});
    root.add(g);
    root.add(Theme.text(this, GAME_W / 2, GAME_H / 2 - 100, '¿Abandonar la carrera?', { size: 38, style: 'heading', color: INK }));
    root.add(Theme.text(this, GAME_W / 2, GAME_H / 2 - 30, 'Tus récords y premios se quedan guardados.\nLa próxima carrera empezará en el piso 1.', { size: 24, color: BROWN }));
    root.add(new Button(this, GAME_W / 2 - 150, GAME_H / 2 + 90, { text: 'Seguir', width: 250, height: 76, fontSize: 30, color: 'ok', onClick: () => { root.destroy(); this.confirm = null; } }));
    root.add(new Button(this, GAME_W / 2 + 150, GAME_H / 2 + 90, { text: 'Abandonar', width: 250, height: 76, fontSize: 30, color: 'bad', onClick: () => { Tower.abandon(); this.scene.restart({}); } }));
  }

  // ---------------------------------------------------------------- entre pisos
  floorView(cur) {
    const s = this.summary;
    AudioManager.play('tw_clear');
    Theme.title(this, GAME_W / 2, 176, `¡Piso ${s.floor} superado!`, 62);
    card(this, 430, 512, 620, 544);
    cardTitle(this, 430, 280, 620, s.kind === 'legendBoss' ? 'Jefe legendario derrotado' : s.kind === 'boss' ? 'Jefe derrotado' : s.kind === 'elite' ? 'Élite derrotado' : 'Resumen del piso', 0x1e9e54);
    pic(this, 190, 350, 'icon_coin', 48);
    label(this, 226, 350, `+${s.coins} monedas`, { size: 32, style: 'heading', color: '#B8860B' });
    pic(this, 510, 350, 'icon_star', 46);
    label(this, 544, 350, `+${s.xp} XP`, { size: 30, style: 'heading', color: '#6A3FD1' });
    const rows = [
      ['Tiempo del piso', fmtTime(s.timeMs)],
      ['Enemigos derrotados', s.kills],
      ['Multiplicaciones acertadas', `${s.correct} de ${s.correct + s.wrong}`],
      ['Tu mejor piso', s.bestFloor],
    ];
    rows.forEach(([n, v], i) => statRow(this, 160, 412 + i * 42, 540, n, v));
    label(this, 160, 412 + rows.length * 42, 'Modificadores superados', { size: 25 });
    if (!s.modifiers.length) Theme.text(this, 700, 412 + rows.length * 42, 'Ninguno', { size: 27, style: 'heading', color: INK }).setOrigin(1, 0.5);
    s.modifiers.forEach((id, i) => pic(this, 676 - i * 56, 412 + rows.length * 42, Tower.MODIFIERS[id].icon, 46));
    let y = 412 + (rows.length + 1) * 42 + 26;
    if (s.chests.length) {
      label(this, 160, y + 18, s.chests.length > 1 ? '¡Cofres de premio!' : '¡Cofre de premio!', { size: 25, style: 'heading', color: INK });
      s.chests.forEach((t, i) => {
        const im = pic(this, 470 + i * 110, y + 16, `${Chests.TIER_INFO[t].texture}_closed`, 84);
        this.tweens.add({ targets: im, angle: { from: -5, to: 5 }, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      });
      y += 92;
    }
    if (s.milestone) {
      const g = this.add.graphics();
      g.fillStyle(0xfff0b8, 1).fillRoundedRect(150, y - 22, 560, 58, 14);
      g.lineStyle(3, 0xd99a10, 1).strokeRoundedRect(150, y - 22, 560, 58, 14);
      Theme.text(this, 430, y + 6, `Hito: ${s.milestone.text} +${s.milestone.coins} monedas`, { size: 22, style: 'heading', color: '#8A5A00', wrap: 540 });
    }
    if (s.isRecord) recordBadge(this, 1260, 170, '¡Nuevo récord!');
    Theme.text(this, 430, 812, `Carrera: ${s.run.floors} ${s.run.floors === 1 ? 'piso' : 'pisos'} · ${s.run.kills} enemigos · ${fmtTime(s.run.timeMs)} · ${s.run.coins} monedas`, { size: 22, color: '#FFFFFF', stroke: '#2B2D42', strokeThickness: 5 });

    const info = Tower.info(cur.floor, cur.seed);
    this.floorCard(1130, 460, info, 'Siguiente piso');
    new Button(this, 1130, 734, { text: `Subir al piso ${cur.floor}`, width: 430, height: 92, fontSize: 34, color: 'ok', drawIcon: 'next', onClick: () => Tower.start(this) });
    new Button(this, 1130, 826, { text: 'Guardar y salir', width: 330, height: 60, fontSize: 25, color: 'blue', onClick: () => Transitions.go(this, 'Tower', {}) });
    if (Chests.count() > 0) new Button(this, 430, 858, { text: `Abrir cofres (${Chests.count()})`, width: 320, height: 56, fontSize: 24, color: 'gold', onClick: () => Transitions.go(this, 'ChestOpen', { back: 'Tower', backData: { view: 'floor', summary: s } }) });
  }

  // ---------------------------------------------------------------- fin de la carrera
  endView() {
    const s = this.summary;
    const r = Tower.records();
    AudioManager.play('tw_end');
    Theme.title(this, GAME_W / 2, 168, s.floor > 0 ? `¡Llegaste al piso ${s.floor}!` : 'La Torre te espera', 60);
    card(this, GAME_W / 2, 512, 760, 484);
    cardTitle(this, GAME_W / 2, 310, 760, 'Resumen de la carrera', 0x6a3fd1);
    pic(this, 520, 436, 'mode_tower', 150);
    const x = 640;
    const rows = [
      ['Pisos superados', s.floor],
      ['Enemigos derrotados', s.kills],
      ['Tiempo', fmtTime(s.timeMs)],
      ['Monedas ganadas', s.coins],
      ['Experiencia', `${s.xp} XP`],
      ['Tu récord', `Piso ${r.bestFloor}`],
    ];
    rows.forEach(([n, v], i) => statRow(this, x, 368 + i * 40, 500, n, v));
    label(this, 450, 624, 'Cofres de esta carrera', { size: 24 });
    chestRow(this, 450, 692, s.chests, { empty: 'Ninguno: hay un cofre cada 5 pisos' });
    if (s.isRecord) recordBadge(this, 1320, 330, '¡Nuevo récord\npersonal!');
    Theme.text(this, GAME_W / 2, 232, s.floor > 0 ? '¡Qué gran subida! Cada carrera se te dará mejor.' : 'El primer piso se resiste… ¡a por él otra vez!', { size: 24, color: '#FFFFFF', stroke: '#2B2D42', strokeThickness: 5 });
    new Button(this, GAME_W / 2 - 200, 818, { text: 'Nueva carrera', width: 360, height: 88, fontSize: 32, color: 'ok', drawIcon: 'restart', onClick: () => Tower.start(this, { resume: false }) });
    new Button(this, GAME_W / 2 + 200, 818, { text: 'Volver', width: 300, height: 88, fontSize: 32, color: 'blue', drawIcon: 'back', onClick: () => Transitions.go(this, 'Tower', {}) });
  }
}
