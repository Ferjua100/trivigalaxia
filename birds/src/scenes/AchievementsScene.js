// Logros: pestañas Logros (cuadrícula con progreso), Insignias (colección de medallas),
// Misiones diarias (con botón Reclamar) y Cofres (abrir los cofres pendientes).
// La pestaña Logros se desplaza en vertical arrastrando (DragScroll mueve la cámara);
// la barra superior y las pestañas son fijas (scrollFactor 0).
// EXPANSIÓN 2.0: pestaña "Semanales" (3 misiones grandes por semana con cofre dorado), etiqueta "¡Nuevo!"
// en los logros 2.0 y la vitrina de Insignias se desplaza si no cabe.

import { GAME_W, GAME_H, COLORS, FONTS, DEPTHS } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import EventBus from '../core/EventBus.js';
import { TIERS } from '../data/achievements.js';
import Theme from '../ui/Theme.js';
import Button from '../ui/Button.js';
import Toast from '../ui/Toast.js';
import Transitions from '../ui/Transitions.js';
import TopBar, { makeCounter, fitImage } from '../ui/TopBar.js';
import DragScroll from '../ui/DragScroll.js';
import { Segmented } from '../ui/Toggle.js';
import ChestOpening from '../ui/ChestOpening.js';
import { makeBadge, chestKey } from '../ui/Badges.js';
import { initProgression, Progression, Achievements, DailyMissions, Chests } from '../progression/index.js';

const HEADER_H = 222; // franja fija superior (barra + pestañas)
const COLS = 4;
const CARD_W = 360;
const CARD_H = 178;
const GAP = 22;

const GROUP_ICON = { practice: 'icon_star', smash: 'icon_slingshot', goal: 'icon_trophy' };

export default class AchievementsScene extends Phaser.Scene {
  constructor() {
    super('Achievements');
  }

  init(data) {
    this.tab = (data && data.tab) || 'achievements';
  }

  create() {
    initProgression(this.game);
    // fondo fijo
    const g = this.add.graphics().setScrollFactor(0);
    g.fillGradientStyle(0xff6fa8, 0xff6fa8, 0x7e57c2, 0x7e57c2, 1);
    g.fillRect(0, 0, GAME_W, GAME_H);
    if (this.textures.exists('title_art')) {
      const bg = this.add.image(GAME_W / 2, GAME_H / 2, 'title_art').setAlpha(0.18).setScrollFactor(0);
      bg.setScale(Math.max(GAME_W / bg.width, GAME_H / bg.height));
    }
    // franja superior que tapa el contenido al desplazarlo
    const head = this.add.graphics().setScrollFactor(0).setDepth(DEPTHS.hud - 1);
    head.fillGradientStyle(0xff6fa8, 0xff6fa8, 0xd264b6, 0xd264b6, 1);
    head.fillRect(0, 0, GAME_W, HEADER_H);
    head.fillStyle(COLORS.border, 0.35).fillRect(0, HEADER_H - 6, GAME_W, 6);

    this.topBar = new TopBar(this, { title: 'Logros', back: 'Menu', coins: Progression.coins, ribbonColor: 0xff6fa8 });
    this.gemCounter = makeCounter(this, GAME_W - 345, 62, 'icon_gem', Progression.gems).setDepth(DEPTHS.hud);

    const chests = Chests.pendingCount();
    this.tabs = new Segmented(this, GAME_W / 2, 172, {
      options: [
        { value: 'achievements', label: 'Logros', color: COLORS.primary },
        { value: 'badges', label: 'Insignias', color: COLORS.goldDark },
        { value: 'missions', label: 'Misiones', color: COLORS.ok },
        { value: 'weekly', label: 'Semanales', color: 0x3f8ee6 },
        { value: 'chests', label: 'Cofres', color: 0x9c6ade },
      ],
      value: this.tab,
      itemWidth: 250,
      itemHeight: 70,
      fontSize: 32,
      onChange: (v) => this.showTab(v),
    });
    this.tabs.setDepth(DEPTHS.hud);
    this.tabs.setScrollFactor(0);
    this.tabs.list.forEach((c) => {
      c.setScrollFactor(0);
      c.list.forEach((ch) => ch.setScrollFactor(0));
    });
    // puntos de aviso en las pestañas con cosas pendientes
    this.dots = {};
    const addDot = (idx, key, n) => {
      const it = this.tabs.items[idx];
      const d = this.add.container(this.tabs.x + it.x + 110, this.tabs.y - 30).setDepth(DEPTHS.hud + 1).setScrollFactor(0);
      const dg = this.add.graphics().setScrollFactor(0);
      dg.fillStyle(COLORS.border, 1).fillCircle(0, 0, 21);
      dg.fillStyle(COLORS.bad, 1).fillCircle(0, 0, 17);
      const t = this.add.text(0, -1, String(n), { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '22px', color: '#FFFFFF' }).setOrigin(0.5).setScrollFactor(0);
      d.add([dg, t]);
      d.setVisible(n > 0);
      this.dots[key] = { d, t };
    };
    addDot(2, 'missions', DailyMissions.dailyClaimableCount());
    addDot(3, 'weekly', DailyMissions.weeklyClaimableCount());
    addDot(4, 'chests', chests);

    this.scroller = new DragScroll(this, { axis: 'y', min: 0, max: 0, onScroll: () => this.syncAchievementRows() });
    this.content = null;
    this.showTab(this.tab);

    const onMoney = () => this.refreshCounters();
    EventBus.on('coins:changed', onMoney);
    EventBus.on('gems:changed', onMoney);
    this.events.once('shutdown', () => {
      EventBus.off('coins:changed', onMoney);
      EventBus.off('gems:changed', onMoney);
    });

    Transitions.enter(this);
    AudioManager.playMusic('menu');
  }

  refreshCounters() {
    if (!this.sys.isActive()) return;
    if (this.topBar.coins) this.topBar.coins.setValue(Progression.coins);
    this.gemCounter.setValue(Progression.gems);
    const upd = (key, n) => {
      const o = this.dots[key];
      if (!o) return;
      o.t.setText(String(n));
      o.d.setVisible(n > 0);
    };
    upd('missions', DailyMissions.dailyClaimableCount());
    upd('weekly', DailyMissions.weeklyClaimableCount());
    upd('chests', Chests.pendingCount());
  }

  showTab(tab) {
    this.tab = tab;
    this.achLayout = null;
    this.achRows = new Map();
    if (this.content) this.content.destroy();
    this.content = this.add.container(0, 0);
    this.cameras.main.scrollY = 0;
    this.scroller.setBounds(0, 0);
    this.scroller.scrollTo(0, true);
    if (tab === 'achievements') this.buildAchievements();
    else if (tab === 'badges') this.buildBadges();
    else if (tab === 'missions') this.buildMissions();
    else if (tab === 'weekly') this.buildWeekly();
    else this.buildChests();
    this.content.setAlpha(0);
    this.tweens.add({ targets: this.content, alpha: 1, duration: 180 });
    this.refreshCounters();
  }

  /** Fija scrollFactor 0 en todo el contenido (pestañas sin desplazamiento) */
  pinContent() {
    const pin = (o) => {
      if (o.setScrollFactor) o.setScrollFactor(0);
      if (o.list) o.list.forEach(pin);
    };
    pin(this.content);
  }

  bar(x, y, w, h, frac, color = COLORS.ok) {
    const g = this.add.graphics();
    g.fillStyle(COLORS.border, 0.35).fillRoundedRect(x - 2, y - 2, w + 4, h + 4, (h + 4) / 2);
    g.fillStyle(0xe8dcc6, 1).fillRoundedRect(x, y, w, h, h / 2);
    if (frac > 0) {
      g.fillStyle(color, 1).fillRoundedRect(x, y, Math.max(h, w * Math.min(1, frac)), h, h / 2);
      g.fillStyle(0xffffff, 0.35).fillRoundedRect(x + 5, y + 3, Math.max(0, w * Math.min(1, frac) - 10), h * 0.3, 3);
    }
    return g;
  }

  // ---------------------------------------------------------------------------
  // Pestaña: Logros
  // ---------------------------------------------------------------------------
  buildAchievements() {
    const all = Achievements.getAll();
    const done = all.filter((a) => a.unlocked).length;
    const sumY = HEADER_H + 34;
    this.content.add(Theme.text(this, GAME_W / 2, sumY, `Conseguidos: ${done} de ${all.length}`, { size: 34, style: 'heading', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 7 }));
    const totalW = COLS * CARD_W + (COLS - 1) * GAP;
    const left = (GAME_W - totalW) / 2 + CARD_W / 2;
    const top = sumY + 40 + CARD_H / 2;
    // AUDITORÍA 4.0: solo existen las tarjetas de las filas que se ven (y una de margen). Antes se creaban las 109
    // de golpe (más de 1.500 objetos y 600 texturas de texto); ahora se crean y se destruyen al desplazar la lista.
    this.achLayout = { all, left, top };
    this.achRows = new Map();
    const rows = Math.ceil(all.length / COLS);
    const bottom = top + (rows - 1) * (CARD_H + GAP) + CARD_H / 2 + 40;
    this.scroller.setBounds(0, Math.max(0, bottom - GAME_H));
    this.syncAchievementRows();
  }

  /** Crea las filas de logros que entran en pantalla y destruye las que quedan lejos */
  syncAchievementRows() {
    const L = this.achLayout;
    if (!L || !this.content || this.tab !== 'achievements') return;
    const pitch = CARD_H + GAP;
    const y0 = L.top - CARD_H / 2;
    const sy = this.cameras.main.scrollY;
    const rows = Math.ceil(L.all.length / COLS);
    const first = Math.max(0, Math.floor((sy - pitch - y0) / pitch));
    const last = Math.min(rows - 1, Math.floor((sy + GAME_H + pitch - y0) / pitch));
    for (const [r, cards] of this.achRows) {
      if (r >= first - 1 && r <= last + 1) continue;
      cards.forEach((c) => c.destroy());
      this.achRows.delete(r);
    }
    for (let r = first; r <= last; r++) {
      if (this.achRows.has(r)) continue;
      const cards = [];
      for (let col = 0; col < COLS; col++) {
        const a = L.all[r * COLS + col];
        if (!a) break;
        const card = this.achievementCard(a, L.left + col * (CARD_W + GAP), L.top + r * pitch);
        this.content.add(card);
        cards.push(card);
      }
      this.achRows.set(r, cards);
    }
  }

  achievementCard(a, x, y) {
    const c = this.add.container(x, y);
    const w = CARD_W;
    const h = CARD_H;
    const g = this.add.graphics();
    const tier = TIERS[a.tier];
    Theme.drawPanel(g, -w / 2, -h / 2, w, h, { radius: 24, fill: a.unlocked ? 0xfff6e5 : 0xe9e1d3, border: a.unlocked ? tier.color : COLORS.border, borderWidth: 7, shadow: 8 });
    c.add(g);
    // insignia
    const bx = -w / 2 + 62;
    const badge = makeBadge(this, bx, -8, a.tier, 92);
    if (!a.unlocked) badge.setTint(0x55506a).setAlpha(0.55);
    c.add(badge);
    if (a.icon && this.textures.exists(a.icon)) {
      const ic = fitImage(this.add.image(bx + 30, 34, a.icon), 40);
      if (!a.unlocked) ic.setTint(0x777788);
      c.add(ic);
    }
    if (!a.unlocked && this.textures.exists('icon_lock')) c.add(fitImage(this.add.image(bx - 30, 34, 'icon_lock'), 34));
    const tx = -w / 2 + 122;
    const title = this.add.text(tx, -h / 2 + 22, a.title, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '25px', color: '#2B2D42' }).setOrigin(0, 0);
    if (title.width > w - 136) title.setScale((w - 136) / title.width);
    c.add(title);
    // descripción: letra grande para lectores de 8-9 años; se reduce solo si no cabe en 3 líneas
    const desc = this.add
      .text(tx, -h / 2 + 54, a.description, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '22px', color: '#6b4a2b', wordWrap: { width: w - 136, useAdvancedWrap: true }, lineSpacing: -3 })
      .setOrigin(0, 0);
    for (let fs = 21; desc.height > h - 104 && fs >= 18; fs--) desc.setFontSize(fs);
    c.add(desc);
    // progreso
    const bw = w - 140 - 70;
    c.add(this.bar(tx, h / 2 - 40, bw, 20, a.progress, a.unlocked ? tier.color : COLORS.ok));
    c.add(this.add.text(tx + bw + 8, h / 2 - 30, `${a.current}/${a.target}`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '21px', color: '#5D3A1A' }).setOrigin(0, 0.5));
    // premio (si no está conseguido)
    if (!a.unlocked && a.reward) {
      const parts = [];
      if (a.reward.coins) parts.push(['icon_coin', a.reward.coins]);
      if (a.reward.gems) parts.push(['icon_gem', a.reward.gems]);
      let rx = w / 2 - 18;
      parts.reverse().forEach(([ic, n]) => {
        const t = this.add.text(rx, -h / 2 + 4, String(n), { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '18px', color: '#5D3A1A' }).setOrigin(1, 0);
        c.add(t);
        rx -= t.width + 2;
        if (this.textures.exists(ic)) c.add(fitImage(this.add.image(rx - 11, -h / 2 + 15, ic), 22));
        rx -= 28;
      });
    } else if (a.unlocked) {
      c.add(this.add.text(w / 2 - 18, -h / 2 + 4, tier.name, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '18px', color: tier.hex }).setOrigin(1, 0));
    }
    // EXPANSIÓN 2.0: cinta "¡Nuevo!" en los logros de la expansión
    // VERSIÓN 3.0: la cinta roja "¡Nuevo!" pasa a los logros 3.0; los de la 2.0 llevan una cinta azul "2.0"
    if (a.v2 || a.v3 || a.v4) {
      const tg = this.add.graphics();
      tg.fillStyle(COLORS.border, 1).fillRoundedRect(-w / 2 - 8, -h / 2 - 12, 92, 30, 14);
      tg.fillStyle(a.v4 ? 0x7c4dff : a.v3 ? COLORS.bad : 0x3f8ee6, 1).fillRoundedRect(-w / 2 - 5, -h / 2 - 9, 86, 24, 12);
      c.add(tg);
      c.add(this.add.text(-w / 2 + 38, -h / 2 + 2, a.v4 ? '4.0' : a.v3 ? '3.0' : '2.0', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '17px', color: '#FFFFFF' }).setOrigin(0.5));
    }
    return c;
  }

  // ---------------------------------------------------------------------------
  // Pestaña: Insignias
  // ---------------------------------------------------------------------------
  buildBadges() {
    const counts = Achievements.badgeCounts();
    const all = Achievements.getAll();
    // resumen por niveles
    ['gold', 'silver', 'bronze'].forEach((t, i) => {
      const x = GAME_W / 2 + (i - 1) * 330;
      const y = HEADER_H + 62;
      const g = this.add.graphics();
      g.fillStyle(COLORS.border, 1).fillRoundedRect(x - 150, y - 42, 300, 84, 40);
      g.fillStyle(COLORS.panel, 1).fillRoundedRect(x - 146, y - 38, 292, 76, 36);
      this.content.add(g);
      this.content.add(makeBadge(this, x - 100, y, t, 66));
      const total = all.filter((a) => a.tier === t).length;
      this.content.add(this.add.text(x - 56, y, `${TIERS[t].name}: ${counts[t]}/${total}`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '30px', color: TIERS[t].hex }).setOrigin(0, 0.5));
    });
    // vitrina de medallas
    const cols = 10;
    const cw = 146;
    const chH = 132;
    const left = GAME_W / 2 - ((cols - 1) * cw) / 2;
    const top = HEADER_H + 165;
    const shelf = this.add.graphics();
    Theme.drawPanel(shelf, left - cw / 2 - 20, top - 70, cols * cw + 40, Math.ceil(all.length / cols) * chH + 30, { radius: 30, fill: 0x8a5a2b, border: COLORS.border, borderWidth: 8 });
    for (let r = 0; r < Math.ceil(all.length / cols); r++) {
      shelf.fillStyle(0x5d3a1a, 0.6).fillRect(left - cw / 2, top + r * chH + 50, cols * cw, 10);
    }
    this.content.add(shelf);
    all.forEach((a, i) => {
      const x = left + (i % cols) * cw;
      const y = top + Math.floor(i / cols) * chH;
      const b = makeBadge(this, x, y - 4, a.tier, 84);
      if (!a.unlocked) b.setTint(0x2b2440).setAlpha(0.5);
      this.content.add(b);
      if (a.unlocked) this.tweens.add({ targets: b, angle: { from: -4, to: 4 }, duration: 1200 + (i % 5) * 140, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      const t = this.add.text(x, y + 46, a.unlocked ? a.title : '???', { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '15px', color: a.unlocked ? '#FFF6E5' : '#c9b49a', align: 'center' }).setOrigin(0.5, 0.5);
      if (t.width > cw - 8) t.setScale((cw - 8) / t.width);
      this.content.add(t);
      // tocar una insignia muestra su descripción
      const hit = this.add.zone(x, y, cw - 10, chH - 10).setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => {
        if (this.scroller && !this.scroller.wasTap()) return; // arrastre de la vitrina
        AudioManager.play('click');
        Toast.show(this, a.unlocked ? `${a.title}: ${a.description}` : `Insignia secreta: ${a.description}`, { color: TIERS[a.tier].color, size: 28 });
      });
      this.content.add(hit);
    });
    // la vitrina puede ser más alta que la pantalla (65 insignias): se desplaza en vertical
    const rowsN = Math.ceil(all.length / cols);
    const bottom = top - 70 + rowsN * chH + 30 + 40;
    this.scroller.setBounds(0, Math.max(0, bottom - GAME_H));
  }

  // ---------------------------------------------------------------------------
  // Pestaña: Misiones diarias
  // ---------------------------------------------------------------------------
  buildMissions() {
    const list = DailyMissions.getList();
    const ms = DailyMissions.msUntilReset();
    const hh = Math.floor(ms / 3600000);
    const mm = Math.floor((ms % 3600000) / 60000);
    this.content.add(Theme.text(this, GAME_W / 2, HEADER_H + 36, `Misiones de hoy · Nuevas misiones en ${hh} h ${mm} min`, { size: 32, style: 'heading', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 7 }));
    const w = 1240;
    const h = 170;
    list.forEach((m, i) => {
      const y = HEADER_H + 150 + i * (h + 30);
      const c = this.add.container(GAME_W / 2, y);
      const g = this.add.graphics();
      Theme.drawPanel(g, -w / 2, -h / 2, w, h, { radius: 30, fill: m.claimed ? 0xe9e1d3 : COLORS.panel, border: m.done && !m.claimed ? COLORS.ok : COLORS.border, borderWidth: 8 });
      g.fillStyle(m.group === 'goal' ? COLORS.gold : m.group === 'smash' ? COLORS.bad : COLORS.blue, 1).fillCircle(-w / 2 + 90, 0, 56);
      g.lineStyle(6, COLORS.border, 1).strokeCircle(-w / 2 + 90, 0, 56);
      c.add(g);
      const ic = GROUP_ICON[m.group] || 'icon_star';
      if (this.textures.exists(ic)) c.add(fitImage(this.add.image(-w / 2 + 90, 0, ic), 70));
      const tx = -w / 2 + 175;
      const dt = this.add.text(tx, -36, m.title, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '36px', color: '#2B2D42' }).setOrigin(0, 0.5);
      if (dt.width > 520) dt.setScale(520 / dt.width); // títulos 2.0 más largos
      c.add(dt);
      const bw = 520;
      c.add(this.bar(tx, 18, bw, 32, m.progress / m.target, m.done ? COLORS.ok : COLORS.primary));
      c.add(this.add.text(tx + bw / 2, 34, `${m.progress} / ${m.target}`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '24px', color: '#2B2D42', stroke: '#FFFFFF', strokeThickness: 4 }).setOrigin(0.5));
      // premio
      const rx = 260;
      if (this.textures.exists('icon_coin')) c.add(fitImage(this.add.image(rx - 150, 0, 'icon_coin'), 46));
      c.add(this.add.text(rx - 120, 0, `+${m.reward.coins}`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '30px', color: '#D99A10' }).setOrigin(0, 0.5));
      c.add(fitImage(this.add.image(rx - 5, -2, chestKey(this, m.reward.chest)), 66));
      if (m.claimed) {
        c.add(this.add.text(w / 2 - 150, 0, '¡Reclamada!', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '34px', color: '#2ECC71', stroke: '#FFFFFF', strokeThickness: 6 }).setOrigin(0.5));
      } else {
        const btn = new Button(this, w / 2 - 150, 0, {
          text: m.done ? 'Reclamar' : 'En curso',
          width: 240,
          height: 90,
          color: m.done ? 'ok' : 'grey',
          fontSize: 34,
          disabled: !m.done,
          onClick: () => this.claimMission(i),
        });
        c.add(btn);
        if (m.done) this.tweens.add({ targets: btn, scale: 1.06, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      this.content.add(c);
    });
    this.pinContent();
  }

  // ---------------------------------------------------------------------------
  // Pestaña: Misiones semanales (EXPANSIÓN 2.0)
  // ---------------------------------------------------------------------------
  buildWeekly() {
    const list = DailyMissions.getWeekly();
    const ms = DailyMissions.msUntilWeekReset();
    const dd = Math.floor(ms / 86400000);
    const hh = Math.floor((ms % 86400000) / 3600000);
    const when = dd > 0 ? `${dd} ${dd === 1 ? 'día' : 'días'} y ${hh} h` : `${hh} h ${Math.floor((ms % 3600000) / 60000)} min`;
    this.content.add(Theme.text(this, GAME_W / 2, HEADER_H + 36, `Misiones de la semana · Nuevas en ${when}`, { size: 32, style: 'heading', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 7 }));
    const w = 1240;
    const h = 170;
    list.forEach((m, i) => {
      const y = HEADER_H + 150 + i * (h + 30);
      const c = this.add.container(GAME_W / 2, y);
      const g = this.add.graphics();
      Theme.drawPanel(g, -w / 2, -h / 2, w, h, { radius: 30, fill: m.claimed ? 0xe9e1d3 : 0xeef4ff, border: m.done && !m.claimed ? COLORS.ok : COLORS.border, borderWidth: 8 });
      g.fillStyle(0x3f8ee6, 1).fillCircle(-w / 2 + 90, 0, 56);
      g.lineStyle(6, COLORS.border, 1).strokeCircle(-w / 2 + 90, 0, 56);
      c.add(g);
      const ic = GROUP_ICON[m.group] || 'icon_star';
      if (this.textures.exists(ic)) c.add(fitImage(this.add.image(-w / 2 + 90, 0, ic), 70));
      // cinta "Semanal"
      const tg = this.add.graphics();
      tg.fillStyle(COLORS.border, 1).fillRoundedRect(-w / 2 + 34, -h / 2 - 14, 112, 32, 16);
      tg.fillStyle(0x7e57c2, 1).fillRoundedRect(-w / 2 + 37, -h / 2 - 11, 106, 26, 13);
      c.add(tg);
      c.add(this.add.text(-w / 2 + 90, -h / 2 + 2, 'Semanal', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '18px', color: '#FFFFFF' }).setOrigin(0.5));
      const tx = -w / 2 + 175;
      const tt = this.add.text(tx, -36, m.title, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '36px', color: '#2B2D42' }).setOrigin(0, 0.5);
      if (tt.width > 500) tt.setScale(500 / tt.width);
      c.add(tt);
      const bw = 520;
      c.add(this.bar(tx, 18, bw, 32, m.progress / m.target, m.done ? COLORS.ok : 0x7e57c2));
      c.add(this.add.text(tx + bw / 2, 34, `${m.progress} / ${m.target}`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '24px', color: '#2B2D42', stroke: '#FFFFFF', strokeThickness: 4 }).setOrigin(0.5));
      // premio: monedas + gemas + cofre dorado
      const rx = 230;
      if (this.textures.exists('icon_coin')) c.add(fitImage(this.add.image(rx - 140, -22, 'icon_coin'), 40));
      c.add(this.add.text(rx - 114, -22, `+${m.reward.coins}`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '28px', color: '#D99A10' }).setOrigin(0, 0.5));
      if (m.reward.gems) {
        if (this.textures.exists('icon_gem')) c.add(fitImage(this.add.image(rx - 140, 26, 'icon_gem'), 38));
        c.add(this.add.text(rx - 114, 26, `+${m.reward.gems}`, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '28px', color: '#7E57C2' }).setOrigin(0, 0.5));
      }
      c.add(fitImage(this.add.image(rx + 20, -2, chestKey(this, m.reward.chest || 'gold')), 76));
      if (m.claimed) {
        c.add(this.add.text(w / 2 - 150, 0, '¡Reclamada!', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '34px', color: '#2ECC71', stroke: '#FFFFFF', strokeThickness: 6 }).setOrigin(0.5));
      } else {
        const btn = new Button(this, w / 2 - 150, 0, {
          text: m.done ? 'Reclamar' : 'En curso',
          width: 240,
          height: 90,
          color: m.done ? 'ok' : 'grey',
          fontSize: 34,
          disabled: !m.done,
          onClick: () => this.claimWeekly(i),
        });
        c.add(btn);
        if (m.done) this.tweens.add({ targets: btn, scale: 1.06, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      this.content.add(c);
    });
    this.pinContent();
  }

  claimWeekly(i) {
    const r = DailyMissions.claimWeekly(i);
    if (!r) return;
    AudioManager.play('coin');
    Toast.show(this, `¡+${r.coins} monedas, +${r.gems} gemas y un cofre dorado!`, { color: COLORS.ok, icon: 'icon_coin' });
    if (r.chest) {
      const res = Chests.open(r.chest.id);
      this.refreshCounters();
      ChestOpening.play(this, { type: r.chest.type, rewards: res, onDone: () => this.showTab('weekly') });
    } else this.showTab('weekly');
  }

  claimMission(i) {
    const r = DailyMissions.claim(i);
    if (!r) return;
    AudioManager.play('coin');
    Toast.show(this, `¡+${r.coins} monedas y un cofre!`, { color: COLORS.ok, icon: 'icon_coin' });
    if (r.chest) {
      const res = Chests.open(r.chest.id);
      this.refreshCounters();
      ChestOpening.play(this, { type: r.chest.type, rewards: res, onDone: () => this.showTab('missions') });
    } else this.showTab('missions');
  }

  // ---------------------------------------------------------------------------
  // Pestaña: Cofres pendientes
  // ---------------------------------------------------------------------------
  buildChests() {
    const list = Chests.list();
    if (!list.length) {
      const c = this.add.container(GAME_W / 2, 540);
      const g = this.add.graphics();
      Theme.drawPanel(g, -440, -200, 880, 400, { radius: 30 });
      c.add(g);
      const ch = fitImage(this.add.image(0, -70, 'icon_chest'), 150).setAlpha(0.6);
      c.add(ch);
      c.add(Theme.text(this, 0, 60, 'No tienes cofres sin abrir', { size: 40, style: 'heading' }));
      c.add(Theme.text(this, 0, 120, 'Gánalos con misiones diarias, jefes, 3 estrellas y subiendo de nivel. ¡También hay en la Tienda!', { size: 26, color: '#5D3A1A', wrap: 780 }));
      this.content.add(c);
      this.pinContent();
      return;
    }
    // 4.0: cinco categorías → resumen por categoría («2 de oro · 7 de madera»), las mejores primero
    const inv = Chests.inventory();
    const parts = [...Chests.TIERS].reverse().filter((k) => inv[k] > 0).map((k) => `${inv[k]} ${k === 'legend' ? (inv[k] === 1 ? 'legendario' : 'legendarios') : k === 'epic' ? (inv[k] === 1 ? 'épico' : 'épicos') : `de ${Chests.TIER_INFO[k].short.toLowerCase()}`}`);
    this.content.add(
      Theme.text(this, GAME_W / 2, HEADER_H + 36, `Tienes ${list.length} ${list.length === 1 ? 'cofre' : 'cofres'}: ${parts.join(' · ')}`, {
        size: 32,
        style: 'heading',
        color: '#FFFFFF',
        stroke: '#5D3A1A',
        strokeThickness: 7,
      }),
    );
    // los dorados primero; como máximo 8 a la vista
    const shown = list.slice(0, 8); // Chests.list() ya viene ordenada de mejor a peor
    const cols = 4;
    const cw = 330;
    const chH = 300;
    shown.forEach((chest, i) => {
      const x = GAME_W / 2 + ((i % cols) - (Math.min(cols, shown.length) - 1) / 2) * cw;
      const y = HEADER_H + 210 + Math.floor(i / cols) * (chH + 10);
      const c = this.add.container(x, y);
      const g = this.add.graphics();
      Theme.drawPanel(g, -145, -135, 290, 280, { radius: 28, fill: chest.type === 'gold' ? 0xfff0c2 : COLORS.panel, border: chest.type === 'gold' ? COLORS.goldDark : COLORS.border, borderWidth: 8 });
      c.add(g);
      const im = fitImage(this.add.image(0, -50, chestKey(this, chest.type)), 140);
      c.add(im);
      this.tweens.add({ targets: im, angle: { from: -3, to: 3 }, duration: 500 + i * 70, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      c.add(Theme.text(this, 0, 40, (Chests.TIER_INFO[chest.type] || {}).short || (chest.type === 'gold' ? 'Dorado' : 'De madera'), { size: 28, style: 'heading' })); // 4.0: cinco categorías
      const btn = new Button(this, 0, 100, { text: 'Abrir', width: 200, height: 76, color: chest.type === 'gold' ? 'gold' : 'primary', fontSize: 34, onClick: () => this.openChest(chest) });
      c.add(btn);
      this.content.add(c);
    });
    if (list.length > shown.length) {
      this.content.add(Theme.text(this, GAME_W / 2, GAME_H - 30, `…y ${list.length - shown.length} más`, { size: 28, color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 6 }));
    }
    this.pinContent();
  }

  openChest(chest) {
    const res = Chests.open(chest.id);
    if (!res) return;
    this.refreshCounters();
    ChestOpening.play(this, { type: chest.type, rewards: res, onDone: () => this.showTab('chests') });
  }
}
