// MODO SUPERVIVENCIA ('Survival'). Dueño: agente `tower-survival`.
// Tres vistas según `init({view, summary, run})`:
//   (sin view)  vestíbulo: récords, calendario de oleadas, mejoras y recompensas → empezar / continuar
//   'boss'      jefe final derrotado: resumen, ELEGIR UNA MEJORA y volver al coliseo
//   'end'       fin de la carrera: resumen completo → otra carrera o volver
// Datos: progression/Survival.js (modo 'survival').
import { GAME_W, GAME_H, COLORS } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import SaveManager from '../core/SaveManager.js';
import Survival, { showUpgradeChoice } from '../progression/Survival.js';
import Chests from '../progression/Chests.js';
import { enSuSitio } from '../../casa/juego/Premios.js';
import { OLEADAS_CON_COFRE } from '../../../shared/birds/cofres.js';
import TopBar from '../ui/TopBar.js';
import Button from '../ui/Button.js';
import Theme from '../ui/Theme.js';
import Transitions from '../ui/Transitions.js';
import { lazyBg, sceneBg, card, pic, fmtTime } from '../ui/V4Kit.js';
import { label, statRow, cardTitle, chestRow, recordBadge } from './TowerScene.js';

const INK = '#2B2D42';
const BROWN = '#5D3A1A';
const RED = 0xc0392b;
const KIND = {
  normal: { name: 'Normal', color: 0x8d6e63 },
  special: { name: 'Especiales', color: 0x26a69a },
  elite: { name: 'Élite', color: 0xd99a10 },
  miniboss: { name: 'Minijefe', color: 0x8e44ad },
  boss: { name: 'Jefe final', color: 0xc0392b },
};

export default class SurvivalScene extends Phaser.Scene {
  constructor() {
    super('Survival');
  }

  init(data = {}) {
    this.view = data.view === 'boss' || data.view === 'end' ? data.view : 'lobby';
    this.summary = data.summary || null;
    this.premio = data.premio || null; // [web] promesa: lo que paga la cuenta
    this.runData = data.run || null;
    this.upgradeChoice = null;
  }

  preload() {
    lazyBg(this, 'bg_survival');
  }

  create() {
    sceneBg(this, 'bg_survival', { dim: 0.5 });
    new TopBar(this, { title: 'Supervivencia', back: this.view === 'lobby' ? 'EndgameHub' : () => Transitions.go(this, 'Survival', {}), ribbonColor: RED, coins: SaveManager.get().player.coins });
    if (this.view === 'boss' && this.summary && this.runData) this.bossView();
    else if (this.view === 'end' && this.summary) this.endView();
    else this.lobby();
    Transitions.enter(this);
    AudioManager.playMusic(AudioManager.hasMusic('survival') ? 'survival' : 'menu');
  }

  /** Fila de mejoras conseguidas: icono + nivel */
  upgradeRow(x, y, levels, { size = 60, gap = 92 } = {}) {
    const have = Survival.UPGRADES.filter((u) => levels[u.id] > 0);
    if (!have.length) return label(this, x, y, 'Ninguna todavía', { size: 22, color: '#8A5A2B' });
    have.forEach((u, i) => {
      pic(this, x + size / 2 + i * gap, y, u.icon, size);
      Theme.text(this, x + size + 4 + i * gap, y + 14, `${levels[u.id]}`, { size: 24, style: 'heading', color: '#FFFFFF', stroke: '#2B2D42', strokeThickness: 5 }).setOrigin(0, 0.5);
    });
    return null;
  }

  // ---------------------------------------------------------------- vestíbulo
  lobby() {
    const r = Survival.records();
    const cur = Survival.current();
    // récords
    card(this, 290, 505, 480, 690);
    cardTitle(this, 290, 196, 480, 'Tus récords', RED);
    pic(this, 150, 300, 'mode_survival', 150);
    Theme.text(this, 360, 262, 'Mejor oleada', { size: 26, color: BROWN });
    Theme.text(this, 360, 322, `${r.bestWave}`, { size: 84, style: 'heading', color: '#C0392B', stroke: '#FFFFFF', strokeThickness: 6 });
    const rows = [
      ['Carreras jugadas', r.runs],
      ['Oleadas superadas', r.waves],
      ['Enemigos derrotados', r.kills],
    ];
    rows.forEach(([n, v], i) => statRow(this, 80, 424 + i * 50, 420, n, v));
    label(this, 80, 606, 'Grandes cofres', { size: 25 });
    chestRow(this, 290, 606, r.rewards);
    if (Chests.count() > 0) new Button(this, 290, 812, { text: `Abrir cofres (${Chests.count()})`, width: 320, height: 54, fontSize: 23, color: 'gold', onClick: () => Transitions.go(this, 'ChestOpen', { back: 'Survival', backData: {} }) });
    const toca = OLEADAS_CON_COFRE.find((o) => o > r.bestWave);
    label(this, 80, 682, toca ? 'Próximo Gran cofre' : '¡Tienes los tres Grandes cofres!', { size: 23, color: toca ? BROWN : '#1E9E54' });
    if (toca) {
      pic(this, 114, 736, 'chest_epic_closed', 64);
      label(this, 160, 736, `Oleada ${toca}`, { size: 28, style: 'heading', color: '#B8860B' });
    }

    // centro: calendario de oleadas y botón
    card(this, 800, 372, 500, 424);
    cardTitle(this, 800, 196, 500, 'Las oleadas del coliseo', RED);
    Theme.text(this, 800, 250, 'Las oleadas llegan una tras otra, sin salir.\nSi te quedas sin pájaros, la carrera termina.', { size: 21, color: BROWN });
    Survival.CALENDAR.forEach((k, i) => {
      const col = i % 5;
      const row = Math.floor(i / 5);
      const x = 800 + (col - 2) * 92;
      const y = 334 + row * 108;
      const g = this.add.graphics();
      g.fillStyle(0x2b2d42, 1).fillRoundedRect(x - 42, y - 42, 84, 88, 14);
      g.fillStyle(KIND[k].color, 1).fillRoundedRect(x - 38, y - 38, 76, 80, 12);
      g.fillStyle(0xffffff, 0.2).fillRoundedRect(x - 32, y - 34, 64, 14, 7);
      Theme.text(this, x, y - 8, `${i + 1}`, { size: 36, style: 'heading', color: '#FFFFFF', stroke: '#2B2D42', strokeThickness: 5 });
      Theme.text(this, x, y + 26, KIND[k].name, { size: 13, style: 'heading', color: '#FFFFFF' });
      // la mejora se elige al superar estas oleadas
      if ([2, 4, 6, 8, 10].includes(i + 1)) pic(this, x + 32, y - 36, 'icon_star', 30);
    });
    Theme.text(this, 800, 548, 'El calendario se repite cada 10 oleadas, cada vez más duro.\nLa estrella marca las oleadas que dan una mejora a elegir.', { size: 17, color: '#8A5A2B' });
    new Button(this, 800, cur ? 650 : 676, { text: cur ? `Continuar: oleada ${cur.wave}` : 'Entrar al coliseo', width: 440, height: 92, fontSize: 34, color: 'ok', drawIcon: 'play', onClick: () => Survival.start(this, { resume: true }) });
    if (cur) {
      Theme.text(this, 800, 716, `Llevas ${cur.waves || 0} ${cur.waves === 1 ? 'oleada' : 'oleadas'} · ${cur.kills || 0} enemigos · ${(cur.upgrades || []).length} mejoras`, { size: 22, color: '#FFFFFF', stroke: '#2B2D42', strokeThickness: 5 });
      new Button(this, 800, 778, { text: 'Empezar de nuevo', width: 330, height: 56, fontSize: 23, color: 'grey', onClick: () => { Survival.abandon(); this.scene.restart({}); } });
    } else Theme.text(this, 800, 756, r.lastRun ? `Última carrera: oleada ${r.lastRun.wave} · ${r.lastRun.kills} enemigos` : '¿Hasta qué oleada aguantarás?', { size: 23, color: '#FFFFFF', stroke: '#2B2D42', strokeThickness: 5 });

    // mejoras
    card(this, 1310, 505, 480, 690);
    cardTitle(this, 1310, 196, 480, 'Mejoras temporales', 0x1e88e5);
    Theme.text(this, 1310, 250, 'Eliges una de tres. Se acumulan\ndurante toda la carrera.', { size: 21, color: BROWN });
    Survival.UPGRADES.forEach((u, i) => {
      const y = 332 + i * 100;
      const g = this.add.graphics();
      g.fillStyle(0xf3e6cb, 1).fillRoundedRect(1090, y - 44, 440, 90, 14);
      pic(this, 1140, y, u.icon, 76);
      label(this, 1190, y - 22, u.name, { size: 24, style: 'heading', color: INK });
      label(this, 1190, y + 14, u.desc, { size: 16, wrap: 330 });
    });
  }

  // ---------------------------------------------------------------- jefe final derrotado
  bossView() {
    const s = this.summary;
    const run = this.runData;
    AudioManager.play('tw_clear');
    Theme.title(this, GAME_W / 2, 176, '¡Jefe final derrotado!', 62);
    card(this, GAME_W / 2, 470, 760, 440);
    cardTitle(this, GAME_W / 2, 290, 760, `Oleada ${s.wave} superada`, 0x1e9e54);
    pic(this, 520, 360, 'icon_coin', 48);
    enSuSitio(this, label(this, 556, 360, 'Contando tus monedas…', { size: 30, style: 'heading', color: '#B8860B' }), this.premio, { nada: 'Hoy no hay más monedas aquí' });
    statRow(this, 480, 424, 640, 'Enemigos derrotados en la carrera', run.kills || 0);
    statRow(this, 480, 470, 640, 'Tu mejor oleada', s.bestWave || s.wave);
    label(this, 480, 536, s.chests.length ? '¡Has ganado un Gran cofre!' : `El próximo Gran cofre, en la oleada ${OLEADAS_CON_COFRE.find((o) => o > s.wave) ?? OLEADAS_CON_COFRE.at(-1)}`, { size: 24 });
    s.chests.forEach((t, i) => {
      const im = pic(this, 1060 + i * 110, 536, `${Chests.TIER_INFO[t].texture}_closed`, 84);
      this.tweens.add({ targets: im, angle: { from: -5, to: 5 }, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    });
    if (s.milestone) Theme.text(this, GAME_W / 2, 610, s.milestone.text, { size: 22, style: 'heading', color: '#8A5A00' });
    label(this, 480, 654, 'Tus mejoras', { size: 22 });
    this.rowY = 654;
    this.drawUpgrades(run);
    if (s.isRecord) recordBadge(this, 1310, 300, '¡Nuevo\nrécord!');
    this.goBtn = new Button(this, GAME_W / 2, 790, { text: `Volver al coliseo: oleada ${run.wave}`, width: 560, height: 92, fontSize: 32, color: 'ok', drawIcon: 'next', onClick: () => Survival.start(this, { resume: true }) });
    this.exitBtn = new Button(this, GAME_W / 2 + 480, 800, { text: 'Guardar y salir', width: 300, height: 60, fontSize: 24, color: 'blue', onClick: () => Transitions.go(this, 'Survival', {}) });
    // la mejora de la oleada del jefe se elige aquí (una sola vez: queda apuntada en la carrera guardada)
    const options = run.bossPick === s.wave ? [] : Survival.offer(s.wave, run.seed, run);
    if (options.length) {
      this.time.delayedCall(700, () =>
        showUpgradeChoice(this, options, (id) => {
          this.upgradeChoice = null;
          Survival.applyPick(run, id);
          run.bossPick = s.wave;
          Survival.saveCurrent(run);
          this.drawUpgrades(run);
        }),
      );
    }
  }

  drawUpgrades(run) {
    for (const o of this.upObjs || []) if (o && o.scene) o.destroy();
    const before = new Set(this.children.list);
    this.upgradeRow(640, this.rowY, Survival.levels(run), { size: 52, gap: 86 });
    this.upObjs = this.children.list.filter((o) => !before.has(o));
  }

  // ---------------------------------------------------------------- fin de la carrera
  endView() {
    const s = this.summary;
    const r = Survival.records();
    AudioManager.play('tw_end');
    Theme.title(this, GAME_W / 2, 168, s.wave > 0 ? `¡Aguantaste ${s.wave} ${s.wave === 1 ? 'oleada' : 'oleadas'}!` : 'El coliseo te espera', 60);
    Theme.text(this, GAME_W / 2, 232, s.wave > 0 ? '¡Gran combate! Con otras mejoras llegarás aún más lejos.' : 'La primera oleada se resiste… ¡a por ella otra vez!', { size: 24, color: '#FFFFFF', stroke: '#2B2D42', strokeThickness: 5 });
    card(this, GAME_W / 2, 512, 760, 484);
    cardTitle(this, GAME_W / 2, 310, 760, 'Resumen de la carrera', RED);
    pic(this, 520, 436, 'mode_survival', 150);
    const rows = [
      ['Oleadas superadas', s.wave],
      ['Enemigos derrotados', s.kills],
      ['Tiempo', fmtTime(s.timeMs)],
      ['Por esta última oleada', ''],
      ['Tu récord', `Oleada ${r.bestWave}`],
    ];
    rows.forEach(([n, v], i) => statRow(this, 640, 372 + i * 44, 500, n, v));
    enSuSitio(this, statRow(this, 640, 372 + 3 * 44, 500, '', '…', { color: '#B8860B' }), this.premio, { nada: 'Sin monedas' });
    label(this, 450, 622, 'Mejoras', { size: 23 });
    this.upgradeRow(620, 622, Survival.levels({ upgrades: s.upgrades || [] }), { size: 50, gap: 84 });
    label(this, 450, 700, 'Cofres', { size: 23 });
    chestRow(this, 620, 700, s.chests, { empty: `Hay uno en la oleada ${OLEADAS_CON_COFRE.find((o) => o > r.bestWave) ?? OLEADAS_CON_COFRE.at(-1)}` });
    if (s.isRecord) recordBadge(this, 1320, 330, '¡Nuevo récord\npersonal!');
    new Button(this, GAME_W / 2 - 200, 818, { text: 'Otra carrera', width: 360, height: 88, fontSize: 32, color: 'ok', drawIcon: 'restart', onClick: () => Survival.start(this, {}) });
    new Button(this, GAME_W / 2 + 200, 818, { text: 'Volver', width: 300, height: 88, fontSize: 32, color: 'blue', drawIcon: 'back', onClick: () => Transitions.go(this, 'Survival', {}) });
  }
}
